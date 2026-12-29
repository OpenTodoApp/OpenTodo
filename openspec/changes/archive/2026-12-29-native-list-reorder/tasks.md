## 1. Contract and web

- [x] 1.1 `list-reorder` in `ShellCapability`, `route` documented for `reorder`; `make bridge-contract`
- [x] 1.2 `useListView` marks the reorderable sections (Upcoming's days, a label's groups, the Inbox's and an editable project's sections) only when the shell lists `list-reorder` (vitest `src/app/surfaces/listView.test.tsx`)
- [x] 1.3 `reorder` with a `route` goes to that list: Upcoming's day order, a label's order, positions beside a sibling with manual order switched on (vitest `src/lib/listReorder.test.ts`, `src/lib/intents/tasks.test.ts`)

## 2. Shells

- [x] 2.1 Android and iOS list `list-reorder` with the frame and send `route` with `reorder` (`BridgeFixtureTest`, `FrameTests`)

## 3. Docs and checks

- [x] 3.1 ROADMAP row, changelog fragment `changelog.d/Fixed/native-list-reorder.md`, `make docs`
- [x] 3.2 `npm test` (touched files), typecheck and lint in web/, `make openspec-validate`, Android and iOS unit tests in CI
- [ ] 3.3 Device check on an iPhone through TestFlight: drag in Upcoming, the Inbox, a project and a label; the web list shows the same order after sync Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
