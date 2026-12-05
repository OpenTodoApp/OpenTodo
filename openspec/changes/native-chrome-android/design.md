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

Rejected: one web view per screen (several engines, several IndexedDB connections, and memory). Letting the web app keep animating (the transitions stay web and keep the current gap).

### D2. Who owns which gesture

| Gesture or control | Owner in hosted mode |
| --- | --- |
| Tab bar, add button, holds, minimising | frame |
| System back, predictive back, left-edge swipe on a pushed screen | frame (`back`) |
| Left-edge swipe at a tab's root | frame → `open-drawer`; the drawer is web |
| Row swipes, drags, sheets' drags, pull to sync | web page |
| Page header, menus, dialogs | web page |

The web app turns off its edge swipe, page transitions and `TabBar` when hosted. The frame does not intercept touches inside the page except within 20 dp of the left edge, the same edge width the web app uses.

### D3. Hosted mode in the web app

- The web app is hosted when the channel is open and the shell sent `frame: { tabs: true, back: true }` with `visible`. Hosted mode is a module-level flag read by `phoneFrame.tsx`, `TabBar.tsx`, the router's transition hook and the edge swipe. Each keeps its browser behaviour when the flag is off.
- The page keeps reserving the tab bar's footprint under the last row (the "last row is readable" scenario). The frame sends its bar's height in `frame.insets`, so the CSS variable the reservation uses follows the native bar.
- The minimising of the tab bar is driven by the page's scroll: the web app already computes the direction (`useScrollDirection.ts`) and sends `scroll { direction, atEnd }` events to the frame at most every 100 ms.
- `navigated { route, title, depth, canGoBack, painted }`: `depth` 0 for a tab root (Inbox, Today, Upcoming and the drawer's destinations), more for pushed pages. The frame maps `depth` changes to push, pop or replace.

### D4. The tab bar in Compose

The bar follows `app-shell` "Phone navigation" exactly. It floats as a capsule inset from the sides and above the bottom inset, the current tab is in the strong text tone on a pill, it has counts from `counts` (hidden at zero and on the current tab, part of the accessible name), a hold on Today opens `counts.nextTimedToday` or Today, a hold on Inbox opens the Inbox with quick add, and the bar minimises on scroll down past 24 px and returns on scroll up, at the end, or 600 ms after the scroll stops. With reduced motion it does not move. The add button opens the web quick add (`open-quick-add` with the current route's default date) until `native-quick-add`. The destinations and their order come from the person's preference, sent with `counts` (an additive field `tabs: ["inbox","today","upcoming"]`).

### D5. Cold start

1. The activity draws the frame with the stored theme, the tab bar with the last counts, and the last root screen's snapshot (stored on stop, under the widget publication's rules for encrypted accounts: no snapshot is stored while the account is locked, and none is shown before unlock).
2. The web view loads behind it, as today.
3. On `navigated` with `painted: true`, the snapshot crossfades to the live page.

The time from the launcher tap to the first frame, and to `painted`, are measured with Macrobenchmark on the CI emulator and by hand on both phones, and recorded below. If `painted` exceeds 1.5 s on the slowest phone, the umbrella's "headless entry" risk becomes a task of `native-today-android`.

### D6. The switch

`Native screens (beta)` lives in Settings → Appearance, in the web app, shown when the channel is open and the shell lists `frame`. Turning it on or off sends `frame-setting { on }`. The shell stores it in `SharedPreferences` and recreates the activity's content. It is never synced, because it describes this device's app.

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
