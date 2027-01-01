## 1. Keys

- [x] 1.1 Registry entries `go.space1`..`go.space5` (`g 1`..`g 5`), handled by position among `useSpaces()`; `src/app/sidebarSpace.test.tsx` (g 3 opens the third space, g 5 with three spaces does nothing)
- [x] 1.2 Translations of the labels and descriptions; `make i18n-check`, `make docs`

## 2. Digits

- [x] 2.1 `SegmentedControl` labels="selected" draws a corner keycap per option while hints are on; tooltip names the position key; `src/app/sidebarSpace.test.tsx`
- [x] 2.2 The rail's stacked icons get the same corner digit; `src/app/sidebarSpace.test.tsx`
- [x] 2.3 Story `UI/Segmented control` "Icons with digits", looked at in light and dark

## 3. Wrap-up

- [x] 3.1 Keyboard guide regenerated, changelog fragment, archive with the delta in `openspec/specs/app-shell/spec.md`
