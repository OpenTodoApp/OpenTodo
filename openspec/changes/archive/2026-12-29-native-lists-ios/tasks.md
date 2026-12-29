# Tasks

iOS tasks run `make ios` on the CI's macOS runner. The device checks run on the owner's iPhone through TestFlight. This change needs `native-today-ios`, merged.

## 1. The lists

- [x] 1.1 `ListScreen` draws Upcoming's week (`WeekStrip`), a list's `hue` in the light and a project's `mark` before its title, and leaves out a section's "+" without a quick-add sheet (D3). Verified by shots of Inbox, Upcoming and a project in light and dark at the default and the largest accessibility text size (`ListScreenTests.testTodayShots`); the strip's taps in the device check.
- [x] 1.2 `FrameController` keeps the lists by route and shows the wanted one (D1): `list: true` at depth 0, the list's own page on `pageWanted`, only the shown list subscribed. Verified by `FrameControllerTests` (Inbox native, a board web, back to a list drawn at once, the list's own page).
- [x] 1.3 The kept list (D2): any native list is kept and drawn at launch for its route. Verified by `FrameControllerTests` (a launch draws the kept project).

## 2. Check

- [ ] 2.1 Device check rows in `mobile/AUDIT.md`, on the owner's iPhone through TestFlight: complete and move in the Inbox, Process, Upcoming's week, a project's folds and row folds, Display options and Board from the menu, a label, switching by tab and drawer, a cold start on a project. Needs `ios-distribution` 4.7. Verified by each row's result. Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
- [x] 2.2 `docs/ios-app.md`, `mobile/README.md`, `mobile/contract/parity.json` (the iOS lists' entry), changelog fragment `changelog.d/Added/native-lists-ios.md`. Verified by `make docs-check` and `make repo-check`.
- [x] 2.3 `make openspec-validate`, `make repo-check` and `make check` pass, with the full CI run including iOS. Verified by their exit codes.
