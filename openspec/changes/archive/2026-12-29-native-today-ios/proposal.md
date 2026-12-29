# Native Today on iPhone

The second step of phase 5 of the umbrella change `native-surfaces`. It translates `native-today-android` (archived 2026-12-08) to SwiftUI, inside the iPhone frame of `native-chrome-ios`. Read the Android change's design for the view, the intents, the cards and the start from a kept view; this change records only what differs on iOS.

## Why

Today is the screen people open most, and on iPhone it is still a web page inside the native frame. Scrolling, completing and rescheduling are where native physics are felt first. The web side already exists: the `today` view, the task intents, `covered` and the words the native list draws all shipped with the Android Today, so this change is the iPhone's half only.

## What Changes

- **The native Today in the iPhone app**, drawn with SwiftUI (`native-kit`) over the web view while the frame shows Today:
  - the header with its menu, the tiles, today's events and the cards (briefing, habits, away, Close the day, totals, Log a win);
  - the groups with their actions (Earlier's Reschedule), folding and the paged "more" line;
  - every task as the kit's `TaskRow`: tap the circle or swipe right to complete, swipe left to schedule (the web date sheet), hold for the row's menu, hold and move to reorder where Today allows it, tap to open the task page, pushed by the frame;
  - pull to sync, Undo in the kit's toast, and the empty state.
- **Web where Android is web.** Select, Display options, the date sheet, Log a win and every sheet of the page show the web Today under them while the page says `covered`, as on Android.
- **Instant start.** The last `today` view is kept with the frame's cold-start record and drawn at launch before the web app is ready, under the same rules: same server and build, never for an encrypted or locked account. Intents made before the page is ready wait in the channel.

Not **BREAKING**. No new environment variable, no op field, no server change and no change to the web app. With Native screens off, Today is the web Today.

## Out of scope

- Inbox, Upcoming, projects and labels (`native-lists-ios`), which reuse this change's surface, and the native quick-add sheet (`native-quick-add`, iOS half).
- iPad (`native-tablet-ios`) and iOS 16, as in `native-chrome-ios`.

ROADMAP.md: "Native surfaces", phase 5.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: the native Today on iPhone.

## Impact

- New: `mobile/ios/OpenTodo/Surfaces/List/` (`ListSurface.swift`, `ListModel.swift`, `ListScreen.swift`, `TodayParts.swift`) and their tests.
- Changed: `Frame/FrameController.swift` (the list layer, `covered`, the kept view), `Frame/ColdStart.swift` (the kept view), the gallery (Today's states), `docs/ios-app.md`, `mobile/README.md`, `mobile/contract/parity.json` (Today's iOS entry).
- Size: about 80 KB of Swift. Nothing changes for the web app.
- Device check: on the owner's iPhone through TestFlight, which needs `ios-distribution` 4.7, as for `native-chrome-ios`. Until then the CI simulator's tests and screenshots are the only check.
