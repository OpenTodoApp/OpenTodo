# Tasks

iOS tasks run `make ios` on the CI's macOS runner (the project has no Mac). The device checks run on the owner's iPhone through TestFlight. This change needs `native-chrome-ios`, merged.

## 1. The surface

- [x] 1.1 `Surfaces/List/ListModel.swift` and `ListSurface.swift`: the view, the optimistic overlay with its 10-second restore, the toast and Undo, the menus, the folds, `sync`, and the intents sent as the view prepared them. Verified by `ListSurfaceTests`, which carry over the Android `ListModelTest` cases and the surface cases of `ListScreenUiTest`.
- [x] 1.2 `Surfaces/List/ListScreen.swift` and `TodayParts.swift`: the header and its menu, the tiles, the events and the cards, the groups with their actions and folds, the rows with swipe, hold, drag and tap, pull to sync, the toast and the empty state, with VoiceOver's custom actions (D2, D5). Verified by shots of Today (a full day, Earlier opened, empty) in light and dark at the default and the largest accessibility text size (`ListScreenTests.testTodayShots`; the system menus are seen in the device check), and by `ListScreenTests` (the row's accessible text and actions).

## 2. In the frame

- [x] 2.1 `FrameController` draws the list layer on Today (D3): `covered`, the 400 ms wait, the hidden web view, and the picture of the list for a push. Verified by `FrameControllerTests` driving a page that speaks the channel: the layer shows with a view, steps aside while covered, and a row's tap sends `navigate`.
- [x] 2.2 The kept view (D4): written under the picture's rules and drawn at launch, its intents waiting for the page. Verified by `ColdStartTests` (the view's storage rules) and `FrameControllerTests` (a launch draws the kept Today; a complete before `ready` is sent once after it).

## 3. Measure and check

- [x] 3.1 A 200-row Today renders within its budget in the simulator (`ListScreenTests.testTwoHundredRows`). Verified by the test's measure.
- [ ] 3.2 Device check rows in `mobile/AUDIT.md`, on the owner's iPhone through TestFlight: complete by swipe and by circle, Undo, schedule, the hold menu, reorder, Reschedule on Earlier, a card, Select, pull to sync, a cold start, a locked account, VoiceOver and the largest text size, a fling of 200 rows. Needs `ios-distribution` 4.7. Verified by each row's result. Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
- [x] 3.3 `docs/ios-app.md`: Today in Native screens. `mobile/README.md`: the iOS list surface. `mobile/contract/parity.json`: Today's iOS entry. Changelog fragment `changelog.d/Added/native-today-ios.md`. Verified by `make docs-check` and `make repo-check`.
- [x] 3.4 `make openspec-validate`, `make repo-check` and `make check` pass, with the full CI run including iOS. Verified by their exit codes.
