## 1. Row

- [x] 1.1 `notes` in `RowProperty` and `ROW_PROPERTIES`, named "Notes" in Show on rows (`DisplayPanel.tsx`)
- [x] 1.2 A detailed row shows `CardNotes` under its title unless `notes` is hidden, and leaves out the notes marker while it does; one-line rows are unchanged (vitest `src/app/rowLayouts.test.tsx`)

## 2. Docs

- [x] 2.1 `docs/row-layouts.md` says detailed rows show notes and Notes is under Show on rows; ROADMAP row; changelog fragment `changelog.d/Added/detailed-row-notes.md`; `make docs`

## 3. Check

- [x] 3.1 `npm test` (touched files), `npm run typecheck`, `npm run lint` in web/, `make openspec-validate`
- [ ] 3.2 `make shots` of a detailed project list at 1280 and 390 px, light and dark, before and after Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
