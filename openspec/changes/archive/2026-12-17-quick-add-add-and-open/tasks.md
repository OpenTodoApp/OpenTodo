# Tasks

- [x] 1.1 Ctrl/⌘+Enter in `QuickAdd.tsx` and `NotesLine.tsx` calls `onAddAndOpen`. Verify: `quickAdd.test.tsx` "Ctrl/⌘+Enter adds and opens…" (line, notes, and a screen without the callback adds).
- [x] 1.2 A list's and a section's quick add open the new task (`useListScreen.tsx`, `TaskListView.tsx`, `Sections.tsx`, `followAnchor` in `afterListAdd.ts`). Verify: `addPosition.test.tsx` "add and open from a list (#3138)".
- [x] 1.3 Registry row `quickadd.add-open`, `docs/quick-add.md`, changelog fragment. Verify: `npx vitest run src/lib/shortcuts`, `make docs-check`, `make web-lint`, `make openspec-validate`.
