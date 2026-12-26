## 1. Web

- [x] 1.1 `dropInSection` no longer switches the list to manual order; `useListView` passes no switch (vitest `src/lib/listReorder.test.ts`)

## 2. Android

- [x] 2.1 `ListModel.aim` and `ListModel.dropped`: the line before an item, a heading's drop, its own section alone when it is not `across` (`ListModelTest`)
- [ ] 2.2 `ListDrag`: the list follows a held row, the line or the lit heading, the lifted row and its stand-in, scrolling near the edges; a release without a move opens the menu (`ListScreenUiTest` on the emulator through the `ci.yml` dispatch)

## 3. Docs and checks

- [x] 3.1 Changelog fragment `changelog.d/Fixed/android-list-drag.md`, `make docs`
- [ ] 3.2 Web tests, typecheck and lint, `make openspec-validate`, Android unit and emulator tests in CI
