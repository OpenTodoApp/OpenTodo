# Design: native-chrome-ios

## Context

- `native-chrome-android` (archived) defines the frame: the screen records and their pictures (its D1), who owns which gesture (D2), hosted mode in the web app (D3), the tab bar (D4), the cold start (D5), the switch (D6) and widths (D7). This change keeps all of them and changes only what iOS needs.
- The iPhone app is one `ShellController` with one `WKWebView`, which is also the engine. Its web view has no history back gesture (`allowsBackForwardNavigationGestures = false`). The page's own edge swipe opens the menu (`edge-swipe-menu`).
- `bridge-contract` gives the channel (`SurfaceChannel`, `ChannelPort`). `native-kit` gives the tokens, the theme and Inter in SwiftUI.

## Goals / Non-Goals

**Goals:**
- The Android frame's behaviour on iPhone, with iOS's own transitions and back gesture.
- The pure parts (the stack, the cold start's rules, the bar's order and counts) written and tested as on Android.

**Non-Goals:** native lists, iPad, iOS 16.

## Decisions

### D1. Where the frame is drawn

The app lists `frame` only on an iPhone (`userInterfaceIdiom == .phone`) running iOS 17 or later. The frame is drawn when the setting is on and the page is the server's own: not over a sign-in page of another origin, whose site bar stays. An iPad keeps the web chrome, as an Android window of 600 dp and more does. Rejected: a width rule as on Android. An iPhone in landscape is still a phone, and its frame stays.

### D2. Pictures

`WKWebView.takeSnapshot(with:)` takes the pictures, at the screen's scale halved (`snapshotWidth` = half the view's width), which is the Android frame's memory rule. The same `NavStack` keeps at most 8 pictures and drops them on `memory-low`. A picture that comes back nil is no picture: the screen redraws on return.

### D3. The page has drawn

The Android frame reveals a page once `WebView.postVisualStateCallback` says the web view has drawn it. WebKit has no such call. After `navigated` with `painted: true`, the iOS frame waits for two display frames (`CADisplayLink`), the time WebKit takes to commit the page's layer tree to the screen. It waits at most 400 ms in total from the push, as on Android.

### D4. Gestures

| Gesture or control | Owner in hosted mode |
| --- | --- |
| Tab bar, add button, holds, minimising | frame |
| Left-edge swipe on a pushed page | frame: an interactive pop. The page's picture follows the finger over the picture of the screen below (which starts a third of the width to the left and dimmed). Release past half the width, or a flick, sends `back`. A shorter release springs back. |
| Left-edge swipe at a tab's root | frame → `open-drawer`; the drawer is web |
| Row swipes, drags, sheets, pull to sync | web page |

The swipe is a `UIScreenEdgePanGestureRecognizer` on the web view's container, which UIKit lets win over the page's touches at the edge. The page's own edge swipe is off while framed (its D3). Under Reduce Motion nothing follows the finger: a swipe past the threshold sends `back` at once.

### D5. The tab bar in SwiftUI

The tab bar looks like the Android and web bars. It is a capsule 12 pt in from the sides and 8 pt above the home indicator. The current tab sits on the selected pill. A list with open tasks shows one accent dot, and its count is in the accessible name. The names are dropped while the bar is minimised, and nothing minimises under Reduce Motion. The icons are the web bar's lucide icons, as vector images in the asset catalog. SF Symbols were rejected: they would make the iPhone bar the only one with different icons. The names grow with Dynamic Type up to the Android cap of 1.5×, and all names take the one size at which every name fits. VoiceOver reads each tab as a tab with its whole name and count. A hold plays the system's impact haptic.

### D6. Cold start

The cold start follows the Android rules (its D5):
- the picture is a JPEG in Application Support, and its server, build, route, day and counts are kept in `UserDefaults`;
- only for the server and the app build it was taken on;
- never for an encrypted or locked account;
- deleted on `locked`, `signed-out` and a server change.

At launch, the picture covers the launch colour. The app's `reveal` (`shell-reveal-on-paint`) still decides when the web view shows. The picture stays until the web app says `ready` and the page has drawn (D3), or for 6 s at most.

### D7. Ready

The shell sends its subscriptions again on every `ready` (`SurfaceChannel`). The web channel starts a subscription it already has over, as fixed in `native-lists-polish`, so the frame's `counts` subscription survives the second `ready` that comes once the tasks are loaded.

## Data model, size and budget

- **Data model:** none. The switch and the picture are device storage, never synced.
- **Size:** about 50 KB of Swift and four vector images. The web app is unchanged.
- **Memory:** at most 8 half-scale pictures, about 8 × 1 MB on a 6.1" iPhone, cleared on `memory-low`.
- **Interface budget:** the frame keeps the phone's 2 rows of chrome and the 4-item tab bar.

## Risks / Trade-offs

- [`takeSnapshot` is asynchronous, so a push starts before its picture exists] → The frame keeps a picture of the page whenever it settles, as the Android frame does. A push uses the last one. With none, the page changes in place.
- [Two display frames are not enough on a slow iPhone, and the old rows show for a frame] → The 400 ms cap is the same as on Android. The device check looks for that ghost.
- [No device check before TestFlight works] → The simulator's tests and screenshots run in CI on every change. The device rows wait for `ios-distribution` 4.7, and the switch stays a beta, off by default, until they pass.

## Migration Plan

Behind the switch, off by default. Rollback: the app stops listing `frame`, and the web app keeps its own chrome.
