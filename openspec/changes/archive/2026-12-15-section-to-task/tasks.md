## 1. Action

- [x] 1.1 `sectionToTaskUndoable` in `web/src/lib/undoActions.ts`: one batch, a no-op for a section with open tasks (`npx vitest run src/lib/undoCoverage.test.ts`)
- [x] 1.2 "Turn into task" in `sectionMenuGroups`, from the heading, the board column and the palette, only for an empty section (`npx vitest run src/app/sectionMenu.test.tsx`)

## 2. Docs

- [x] 2.1 `docs/sections-and-boards.md` lists the item (`make docs-check`)
- [x] 2.2 Changelog fragment `changelog.d/Added/section-to-task.md`
