## 1. Surface and tokens

- [ ] 1.1 `--shadow-2`, `--shadow-3` as two layers in `--ot-shadow-near`/`--ot-shadow-far`, declared in the light, dark-media and dark-attribute blocks; `color-scheme` per theme block; verified by `src/ui/tokens` tests and the dark screenshots
- [ ] 1.2 `.pop-option` and the floating scrollbar rule in `index.css`; the hand-made lists (note search, editor lists, "+N more") on `.surface-overlay`; verified by `floatingSurfaces.test.tsx` and the token lint
- [ ] 1.3 `MenuItem`, Combobox options, token and ticked suggestions on the compact metrics, active option `bg-selected`; Reschedule and row Priority narrower; verified by `npm test` in `src/ui` and `src/app`

## 2. Anchored pickers

- [ ] 2.1 `FloatingPanel` in the overlay module; verified by `floatingPanel.test.tsx` (placement, press outside, trigger, nested overlay)
- [ ] 2.2 The list's quick add calendar in a `FloatingPanel` under its button, rows wrapping; verified by `quickAddCalendar.test.tsx` (outside press closes it, the field keeps focus)
- [ ] 2.3 Field-button suggestions placed under their button until the token changes; verified by `quickAddLineTools.test.tsx`

## 3. Docs and gates

- [ ] 3.1 Design system page (surfaces, elevation, rows, scrollbars) and the quick add guide; changelog fragment; `make docs`, `make docs-check`
- [ ] 3.2 Stories for the floating calendar; UI baselines refreshed
- [ ] 3.3 `npm run typecheck`, `npm run lint`, `npm test` (touched areas, `src/app`, `src/phone`), `make i18n-check`, `make openspec-validate`, `make repo-check`
