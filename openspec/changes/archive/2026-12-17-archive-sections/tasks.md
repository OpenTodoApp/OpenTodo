# Tasks: archive-sections

## 1. Data

- [x] 1.1 Add `archived_at` (`kNullableNumber`, default null) to `section` in `internal/sync/ops.go` `Schema`, regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, document it in `docs/sync.md`

## 2. Web

- [x] 2.1 `archiveSectionUndoable` in `web/src/lib/undoActions.ts`; verify `archiveSections.test.tsx` (the field, Undo label, tasks untouched)
- [x] 2.2 "Archive section" and "Unarchive" in the section menu and the command palette; verify `archiveSections.test.tsx` and `sectionMenu.test.tsx`
- [x] 2.3 The folded "Archived sections" group in `listGroups.ts` under every grouping, and no column on the board; verify `archiveSections.test.tsx`, `listGroups.test.ts`, `incrementalEquivalence.test.ts`
- [x] 2.4 Translate the five new messages; verify `make i18n-check`

## 3. Docs

- [x] 3.1 `docs/sections-and-boards.md`, `changelog.d/Added/archive-sections.md`; run `make docs` and `make docs-check`
