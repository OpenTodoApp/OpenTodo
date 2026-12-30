## 1. Contract and web

- [x] 1.1 `list-select` in `ShellCapability`, `select` (`ShellListSelect`) on `ShellListView`, `together` on `ShellListSection`, several `ids` documented for `reorder`; `make bridge-contract`
- [x] 1.2 `listView` and `todayView` give `select` (the header's words, Complete, Delete, More actions) and mark `together` on the Inbox's and an editable project's sections and Upcoming's dated days, only when the shell lists `list-select` (vitest `src/app/surfaces/listView.test.tsx`, `todayView.test.tsx`)
- [x] 1.3 A `reorder` of several tasks is written as the web list's drag of ticked tasks: `gatherInPositions`, `gatherInDay` (vitest `src/lib/listReorder.test.ts`, `src/lib/intents/tasks.test.ts`)
- [x] 1.4 More actions: the `select` sheet with ids ticks them in the web list's selection (vitest)

## 2. Shells

- [ ] 2.1 iOS: selection mode (circles, tap ticks, header count and Done, bottom bar), ticked rows lift in `together` sections and carry the others (`ListModel.gathered`), `list-select` with the frame (`ListSurfaceTests`)
- [ ] 2.2 Android: the same (`ListModel.gathered`, `ListModelTest`, `BridgeFixtureTest`)

## 3. Docs and checks

- [x] 3.1 Changelog fragment `changelog.d/Added/native-list-select.md`, docs `docs/android-app.md`, ROADMAP row, `make docs`
- [ ] 3.2 Web tests, typecheck and lint, `make openspec-validate`, Android and iOS unit tests and the iPhone build in CI
- [ ] 3.3 @person Select several tasks and drag them together in the iPhone app.
  1. In a project with sections, open the menu, choose Select and tick three tasks.
  2. Hold one of the ticked tasks and drag it under another section's heading.
  3. In Upcoming, select two tasks and drag one of them under a task of another day.
  Expect: the ticked tasks move together where you let go, a message offers Undo, and your computer shows the same.
