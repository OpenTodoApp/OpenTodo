# Tasks

## 1. Move to project

- [x] 1.1 `planMoveSection` in `web/src/lib/sections.ts` and `sectionToProjectUndoable` in `web/src/lib/undoActions.ts`. Verify: `npx vitest run src/lib/sectionToProject.test.ts`.
- [x] 1.2 "Move to project…" in the section menu with the project picker (`web/src/app/Sections.tsx`). Verify: `npx vitest run src/app/sectionMenu.test.tsx`.
- [x] 1.3 The help page names it (`docs/sections-and-boards.md`). Verify: `make docs-check`.
