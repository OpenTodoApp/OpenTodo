## 1. Surface and tokens

- [x] 1.1 `--shadow-2`, `--shadow-3` as two layers in `--ot-shadow-near`/`--ot-shadow-far`, declared in the light, dark-media and dark-attribute blocks; `color-scheme` per theme block; verified by `src/ui/tokens` tests and the dark screenshots
- [x] 1.2 `.pop-option` and the floating scrollbar rule in `index.css`; the hand-made lists (note search, editor lists, "+N more") on `.surface-overlay`; verified by `floatingSurfaces.test.ts` and the token lint
- [x] 1.3 `MenuItem`, Combobox options, token and ticked suggestions on the compact metrics, active option `bg-selected`; Reschedule and row Priority narrower; verified by `npm test` in `src/ui` and `src/app`

## 2. Anchored pickers

- [x] 2.1 `FloatingPanel` in the overlay module; verified by `floatingPanel.test.tsx` (placement, press outside, trigger, nested overlay)
- [x] 2.2 The list's quick add calendar in a `FloatingPanel` under its button, rows wrapping; verified by `quickAddCalendar.test.tsx` (outside press closes it, the field keeps focus)
- [x] 2.3 Field-button suggestions placed under their button until the token changes; verified by `quickAddLineTools.test.tsx`

## 3. Docs and gates

- [x] 3.1 Design system page (surfaces, elevation, rows, scrollbars) and the quick add guide; changelog fragment; `make docs`, `make docs-check`
- [x] 3.2 Stories for the floating calendar; UI baselines refreshed
- [x] 3.3 `npm run lint` (on the touched files), `npm test` (touched areas and `src/app/task-list`; `src/phone` left to CI), `make i18n-check`, `make openspec-validate`, `make repo-check`; `tsc` was killed for memory on the shared machine, so `npm run typecheck` ran in CI (Web typecheck, lint, test 1/3) and passed
