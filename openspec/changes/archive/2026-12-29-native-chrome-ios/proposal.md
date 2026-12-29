# Native frame on iPhone: tab bar, add button, navigation and back, around the web pages

The first step of phase 5 of the umbrella change `native-surfaces`. It translates `native-chrome-android` (archived 2026-12-07) to SwiftUI. Read that change's design for the frame's model; this change records only what differs on iOS.

## Why

On iPhone every screen is still the web app's, chrome included. The tab bar scrolls with the page's rendering, a push to a task animates inside the web view, and the left-edge swipe opens the menu even on a pushed page, where iPhone users expect it to go back. The frame fixes all of these at once on every screen. It is also where `native-today-ios` and `native-lists-ios` will live. The web side already exists: hosted mode, the navigation messages and the setting shipped with the Android frame.

## What Changes

- **A native frame in the iPhone app**, drawn with SwiftUI (`native-kit`):
  - the tab bar: Inbox, Today and Upcoming in the person's order, then Search, with the counts;
  - the round add button;
  - the holds on Today and Inbox;
  - minimising on scroll.
  
  It behaves as `app-shell` "Phone navigation" specifies, like the Android frame.
- **Native navigation.**
  - A deeper page is pushed with the iOS slide, the page below following at a third of the distance.
  - On a pushed page, the left-edge swipe goes back interactively: the page follows the finger over the picture of the screen below, as in every iOS app.
  - At a tab's root the same swipe opens the web drawer, as it does today.
- **The switch.** Settings → Appearance → **Native screens (beta)** now shows in the iPhone app as well. It is off by default and kept on the device.
- **A quick start.** The last list's picture and counts are drawn at launch until the live page has drawn, under the Android frame's rules: never for an encrypted account, deleted on lock, sign-out and server change.

Not **BREAKING**. No new environment variable, no op field, no server change and no change to the web app. With the switch off, the app is unchanged.

## Out of scope

- Native lists: `native-today-ios` and `native-lists-ios` come next.
- The native quick-add sheet: the add button opens the web quick add, as the Android frame did before `native-quick-add`.
- iPad: `native-tablet-ios`. The frame is for iPhone only; on iPad the app is unchanged even with the switch on.
- iOS 16: the frame needs iOS 17, the umbrella's minimum for native surfaces. On iOS 16.4 the app keeps the web chrome and does not list `frame`.

ROADMAP.md: "Native surfaces", phase 5.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: the native frame on iPhone.

## Impact

- New: `mobile/ios/OpenTodo/Frame/`, containing `NavStack.swift`, `FrameController.swift`, `TabBar.swift` and `ColdStart.swift`, plus four tab icons in the asset catalog.
- Changed:
  - `Bridge.swift`: the `frame` capability on iPhone with iOS 17;
  - `ShellView.swift`: the frame around the web view;
  - `Prefs.swift`;
  - `docs/ios-app.md`;
  - `mobile/README.md`.
- Size: the frame adds about 50 KB to the app. Nothing changes for the web app.
- Device check: on the owner's iPhone through TestFlight, which needs `ios-distribution` 4.7 (the first real TestFlight run). Until then the CI simulator's tests and screenshots are the only check.
