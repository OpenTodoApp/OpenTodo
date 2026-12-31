## 1. Contract and web

- [x] 1.1 `list-move` in `ShellCapability`, `across` on `ShellListSection`, `section` documented for `reorder`; `make bridge-contract`
- [x] 1.2 `useListView` and `useTodayView` mark `across` on Upcoming's days, Today's parts or editable projects' groups, and the Inbox's and an editable project's sections, only when the shell lists `list-move` (vitest `src/app/surfaces/listView.test.tsx`)
- [x] 1.3 A `reorder` into another section is written as the web list's drop: `dropInDayGroup`, `dropInProjectGroup`, `dropInSection` (vitest `src/lib/listReorder.test.ts`, `src/lib/intents/tasks.test.ts`)

## 2. Shells

- [x] 2.1 iOS: consecutive `across` sections are one run (`ListBlock.span`), `ListModel.landed`, rows carried until the view agrees, `list-move` with the frame (`ListSurfaceTests`, `FrameTests`)
- [x] 2.2 Android: the hold-and-move steps through the run (`ListModel.landed`), rows carried until the view agrees, `list-move` (`ListModelTest`, `BridgeFixtureTest`)

## 3. Row menu

- [x] 3.1 `nestItems` in the row menu of a tree list: Make subtask of “…” and Move out of “…”, as Tab and Shift+Tab (`useListNest`; vitest `src/app/addBelow.test.tsx`), strings in every locale

## 4. Docs and checks

- [x] 4.1 ROADMAP row, changelog fragment `changelog.d/Fixed/native-list-move.md`, `make docs`
- [x] 4.2 Web tests, typecheck and lint, `make openspec-validate`, Android and iOS unit tests in CI
- [ ] 4.3 Device check through TestFlight: Upcoming to another day, Today Morning to Evening, a project's task into another section, Today grouped by Project into another project Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
