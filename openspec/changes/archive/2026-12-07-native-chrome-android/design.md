# Design: native-chrome-android

## Context

- The phone chrome is web: `web/src/app/TabBar.tsx` (destinations, counts, holds, minimising), `phoneFrame.tsx`, page transitions (`archive/2026-11-21-page-transitions`), `swipe-back-follows` and the edge swipe (`app-shell` "Edge swipe goes back or opens the phone menu").
- The Android shell is one `MainActivity` with one `WebView` that is also the engine. Back is handled by `OnBackPressedCallback` forwarding to the page (`shell-repairs`).
- `bridge-contract` gives the channel, the `counts` view and the `navigated` event. `native-kit` gives the components, the theme and Inter.

## Goals / Non-Goals

**Goals:** every screen gains native tab switching, push and pop transitions, and predictive back, with the web pages unchanged inside. No second web view, so the engine stays single.

**Non-Goals:** native content (next change), tablets, and multiple windows.

## Decisions

### D1. One web view, many screens: snapshots make the stack

The engine must stay one web view (umbrella D1). The stack therefore holds **screen records** (`route`, `title`, `kind: hosted | surface`, `snapshot`), not web views. When the frame pushes a hosted screen, it captures a bitmap of the current page (`PixelCopy` of the web view's surface, at 50% scale for memory), asks the web app to `navigate` to the new route, animates the snapshot out and the web view in as soon as the web app reports `navigated` with `painted: true`, and drops to a crossfade if that takes more than 250 ms. Pop is the reverse: the previous screen's snapshot is drawn under the current page during predictive back, and the frame sends `back` on commit. At most 8 snapshots are kept, and older ones are dropped (their screen redraws on return).

**As built, after the first device check (OnePlus 6, Android 11).** `painted` means the web app has drawn; the web view shows it a few frames later, which left a ghost of the old rows on the incoming page. The frame therefore reveals after `WebView.postVisualStateCallback` reports that the web view itself has drawn that state. Back sends `back` at once, so the web view changed under the frame for one frame before `navigated` arrived; the page is now covered with its own picture first, and the picture slides off when `navigated` arrives (or is dropped after 600 ms). The web app says `ready` only once its tasks are loaded, after its first `navigated`, so `ready` no longer clears the screen records; a picture is also taken when the frame starts drawing and when the app goes to the background, which the cold start keeps (D5).

Rejected: one web view per screen (several engines, several IndexedDB connections, and memory). Letting the web app keep animating (the transitions stay web and keep the current gap).

### D2. Who owns which gesture

| Gesture or control | Owner in hosted mode |
| --- | --- |
| Tab bar, add button, holds, minimising | frame |
| System back, predictive back, left-edge swipe on a pushed screen | frame (`back`) |
| Left-edge swipe at a tab's root | frame → `open-drawer`; the drawer is web. With gesture navigation the system's Back owns the screen's edges, so there the swipe is the system's Back and the menu stays a tap away; the frame sets no gesture exclusion, which Android limits and which would take Back from the person |
| Row swipes, drags, sheets' drags, pull to sync | web page |
| Page header, menus, dialogs | web page |

The web app turns off its edge swipe, page transitions and `TabBar` when hosted. The frame does not intercept touches inside the page except within 20 dp of the left edge, the same edge width the web app uses.

### D3. Hosted mode in the web app

- The web app is hosted when the shell lists `frame` and sends the shell event `frame { setting, hosted, insetBottom }`: `setting` is the switch on this device, `hosted` says the frame draws the chrome now (on, and the window narrow enough, D7), `insetBottom` the room its bar takes in CSS pixels. `web/src/app/nativeFrame.ts` holds that state. The web app calls it "framed", because "hosted" already names a hosted server in Settings. While framed, `Shell.tsx` leaves out `TabBar` and the add button, `pageTransition.ts` applies route changes at once and `edgeWatch.ts` turns its edge swipe off. Each keeps its browser behaviour otherwise.
- The page keeps reserving the bar's footprint under the last row (the "last row is readable" scenario): `--tab-bar-h` is set to `insetBottom`.
- The tab bar's rules stay in the web app: where it shows (not on the task page, not under a sheet), when scrolling minimises it (`useScrollDirection.ts`: 24 px down, back on scroll up, at the end or after 600 ms) and where the add button is offered. The page sends `chrome { shown, minimised, add }` when any of them changes, instead of a throttled `scroll { direction, atEnd }`, so each rule exists once and the native bar never covers a sheet.
- `navigated { route, title, canGoBack, depth, step, painted }`. `depth` is `routeDepth` (the depth the web transitions already use: lists 0, Settings 1 to 3, a task 2). `step` is how the web history moved (`push`, `pop` or `replace`), so the frame mirrors the web history exactly rather than guessing from depth: a project opened from a task is a push to depth 0. Each route is reported twice: `painted: false` once its effects ran, `painted: true` two frames later. An encrypted account's reports carry no title.
- Intents: `navigate { route }`, `back` (`history.back()`), `tab { tab, hold }`, `open-drawer` and `open-quick-add`. `tab` runs the web tab bar's own tap and hold code (`useTabActions`), so the holds are not written twice. Without the shell mounted they answer `not-found`.

### D4. The tab bar in Compose

The bar follows `app-shell` "Phone navigation" exactly. It floats as a capsule inset from the sides and above the bottom inset, the current tab is in the strong text tone on a pill, it has counts from `counts` (hidden at zero and on the current tab, part of the accessible name), a hold on Today opens `counts.nextTimedToday` or Today, a hold on Inbox opens the Inbox with quick add, and the bar minimises on scroll down past 24 px and returns on scroll up, at the end, or 600 ms after the scroll stops. With reduced motion it does not move. The add button opens the web quick add (`open-quick-add` with the current route's default date) until `native-quick-add`. The destinations and their order come from the person's preference, sent with `counts` (an additive field `tabs: ["inbox","today","upcoming"]`).

### D5. Cold start

1. The activity draws the frame with the stored theme, the tab bar with the last counts, and the last root screen's snapshot, in place of the launch screen. The snapshot is stored on stop (`frame/ColdStart.kt`, a JPEG in the app's files and its counts in `Prefs`), for the server it was taken on only. An encrypted account keeps none: the shell cannot know before the page loads whether it will start locked, so `counts` says `encrypted` and the shell keeps no picture of such an account's pages. A lock, a sign-out and a server change delete it.
2. The web view loads behind it, as today.
3. On `navigated` with `painted: true`, the snapshot crossfades to the live page.

The time from the launcher tap to the first frame, and to `painted`, are measured with `am start -W` (its `TotalTime` ends at the first drawn frame, which the launch screen holds until the page paints or the cold picture is up): on the CI emulator by `FrameTimingTest`, which prints its figures in the job summary, and by hand on both phones, and recorded below. A Macrobenchmark module was weighed and left out: on the emulator, which draws in software with animations off, its figures would say no more than `am start -W`, and it would be a second Gradle module to keep; the phones' figures decide the budget. Push and pop frame times come from `adb shell dumpsys gfxinfo app.opentodo` after ten pushes and pops on each phone. If `painted` exceeds 1.5 s on the slowest phone, the umbrella's "headless entry" risk becomes a task of `native-today-android`.

| Where | Launch to first frame, no picture | Launch to first frame, from the picture | Push / pop frames (90th percentile) |
| --- | --- | --- | --- |
| CI emulator (API 34, software drawing, warm process, median of 3) | 269 ms | 176 ms | not measured: animations off |
| OnePlus 6, Android 11 (first check, before the cold-start fix) | 1.52 s (switch on and off alike) | none: the picture was never kept | 24 ms on, 32 ms off (Janky 31% and 28%); tab switches 20 ms |
| OnePlus 6, second check (43c80853, picture kept with a local patch) | 1.74 s median | 1.82 s median: the picture is the first frame, but no sooner | not comparable: later pops did not slide (fixed since) |

**The 400 ms budget is not met, and the frame cannot meet it alone.** On the OnePlus 6 the first frame comes about 1.7 s after the tap with or without the picture: the time goes before anything can draw, in the activity's `onCreate`, which creates the web view (the engine's first load in the process). The picture still removes the empty page and the empty list that showed before. Drawing the first frame before the web view exists is the "headless entry" of the umbrella's risks; `native-today-android` takes it as its task 2.7, before its own cold-start budget (its task 3.1).

**Second device check, as fixed.** `onTrimMemory(UI_HIDDEN)` arrives just before `onStop` on that phone and is not low memory: it no longer drops the pictures, which had left the cold start nothing to keep. The cold start's picture now stays until the web app is `ready` (its tasks loaded) and the web view has drawn, so the empty list no longer shows through. A page's picture taken while its slide still ran was skipped, so later pops had nothing to slide: the picture is now taken once the slide ends, retried while anything moves. A push waits up to 400 ms (was 250 ms) for the web view's draw. The tab names grow with the font scale up to 1.5×, so all four fit across a phone at 200%; TalkBack reads the whole name.

**Third device check, as fixed.** "Inbox zero" was a web bug (the list's stored quick filter let no task through while it was read) and is gone. The picture still faded into a page with no rows for 1–3 frames, because `ready` (counts loaded) came before the list drew its rows: under the frame the web app now says `ready` once the list it opened on has marked LIST_READY, or after a second at most. The first task opened slid in blank while its chunks loaded: the phone UI now fetches the task page and its editor once idle. The picture is also tied to the app build, so an update's first launch never shows the old build's page. The tab names fit inside the pill's round ends, auto-sized between their 100% size and 1.5×.
| Owner's phone 2 | to measure | to measure | to measure |

### D6. The switch

`Native screens (beta)` lives in Settings → Appearance, in the web app, shown when the channel is open and the shell lists `frame`. Turning it on or off sends the page event `frame-setting { on }`; the shell answers with a new `frame` event, which moves the switch. The shell stores it in `SharedPreferences` and recreates the activity's content. It is never synced, because it describes this device's app.

### D7. Widths

The frame is used below 600 dp of window width. At 600 dp and above (tablets, unfolded foldables, split screen that grows) the activity shows the web view full-window, as today, and the web app leaves hosted mode. A resize across 600 dp switches at the next navigation, not mid-gesture.

## Data model, size and budget

- Data model: none. The switch and the snapshots are device storage, never synced.
- Web first load: +0.2 KB gzip at most. Hosted mode's code is in the lazy channel chunk except the flag.
- Android: about 0.2 MB for the frame. Memory: at most 8 half-scale snapshots, about 8 × 1.3 MB on a 1080 × 2400 screen, and cleared on `memory-low`.
- Interface budget: the frame keeps the phone's 2 rows of chrome and the 4-item tab bar. Nothing is added.

## Risks / Trade-offs

- [The snapshot shows stale content during a transition] → It is shown at most for the transition (250 ms). On predictive back the preview shows the previous screen as it was, as native apps do.
- [`PixelCopy` of a `WebView` with hardware layers on some devices returns black] → Fall back to a crossfade without a snapshot on those devices, detected on the first capture and remembered.
- [Two systems disagree about where Back goes] → Only the frame decides. The web app's history is navigated by the frame's `back`, and the web app never pops on its own in hosted mode. Tested by the device check's Back matrix.
- [Gestures inside the page near the edge (a row swipe starting at the left)] → The 20 dp edge zone matches the web app's, which already reserves it.

## Migration Plan

Behind the switch, off by default. Rollback: the shell stops listing `frame`, and the web app is never hosted.
