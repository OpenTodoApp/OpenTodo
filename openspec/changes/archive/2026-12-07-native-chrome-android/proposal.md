# Native frame on Android: tab bar, add button, navigation and back, around the web pages

Step 3 of the umbrella change `native-surfaces` (phase 2). Read its design for the frame's role (D4), the switch and fallback (D5) and the rules (D11).

## Why

Most of what still feels "web" in the app happens between screens: the tab bar is part of the page and scrolls with its rendering, a push to a task animates inside the web view, and Back on Android follows the web app's history rather than the system's predictive back. A native frame fixes all of these for every screen at once, before any list is native, and it is where every native surface will live. It is the largest feel gain per line of code in the plan.

## What Changes

- **A native frame in the Android app**, drawn with Compose (`native-kit`): the phone's tab bar (Inbox, Today and Upcoming in the person's order, then Search, with the counts on Inbox and Today from the `counts` view), the round add button beside it, the bar's minimising on scroll, and the holds on Today and Inbox. It behaves as `app-shell` "Phone navigation" specifies.
- **Hosted web pages.** The web app runs in **hosted** mode inside the frame: it leaves out its own tab bar and add button, its page transitions and its edge swipe, reports each route change (`navigated`), and accepts `navigate`, `back`, `open-drawer` and `open-quick-add` from the frame. Its page headers, sheets, dialogs, drawer and quick add stay web.
- **Native navigation.** Moving deeper (a task, a project, Settings) is a native push with the platform's transition. Back, the system back gesture and predictive back go to the previous screen, with a preview of it while the gesture is in progress. The left-edge swipe at a tab's root opens the web drawer, as the web app's edge swipe does today.
- **The switch.** Settings → Appearance → **Native screens (beta)** on Android, a device setting, off by default. On means the frame. Off means the app as today. It shows only with a web app and a shell that support native surfaces.
- **Start from a snapshot.** The frame draws the tab bar and the last screen's snapshot at once on a cold start, and the web view replaces the snapshot when it has drawn.
- **Measurements** the umbrella asks for: the engine's start time with the frame, and the time to the first drawn frame, recorded in the design. These decide whether the engine needs a headless entry (umbrella Risks).

Not **BREAKING**. No new environment variable, no op field and no server change. With the switch off, the app is unchanged.

## Out of scope

- Any native list: `native-today-android` is next.
- A native drawer, a native quick-add sheet (`native-quick-add`) and a native search.
- Tablets (`native-tablet-android`): the frame is shown below 600 dp of width. Wider windows keep today's app even with the switch on.
- iOS: `native-chrome-ios` in phase 5.

ROADMAP.md: "Native surfaces", phase 2.

## Capabilities

### New Capabilities

None. This step adds to `native-surfaces` (introduced by the umbrella), and its delta carries the capability's purpose in case it is archived first.

### Modified Capabilities

- `native-surfaces`: the native frame on Android phones and the Native screens setting.
- `native-shells`: hosted mode and the navigation messages between the frame and the web app.
- `app-shell`: in hosted mode the web app leaves the tab bar, the add button, page transitions and the edge swipe to the frame.

## Impact

- New: `mobile/android/app/src/main/java/app/opentodo/frame/` (`Frame.kt`, `TabBar.kt`, `NavStack.kt`, `Snapshot.kt`).
- Changed: `MainActivity.kt` (hosts the frame around the existing web view when the switch is on), `Channel.kt` (navigation messages), the contract (`navigate`, `back`, `open-drawer`, `open-quick-add`, `navigated` with titles), `web/src/app` (hosted mode in `phoneFrame.tsx`, `TabBar.tsx`, `router.ts`, the transition and edge-swipe code), Settings → Appearance (the switch, Android only for now), `docs/android-app.md`.
- Size: web first load +0.2 KB gzip (the hosted flag check). Android: the frame on top of the kit, about 0.2 MB.
