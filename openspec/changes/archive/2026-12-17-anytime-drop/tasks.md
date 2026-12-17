## 1. Drop

- [x] 1.1 `taskDrop.anytime` on the sidebar's Anytime and `anytimeDropUndoable` in `web/src/lib/undoActions.ts`; dragging a dated task from Today onto Anytime rings it, shows no drop line, clears the date and keeps the project and deadline (`app/sidebarDrop.test.tsx`)
- [x] 1.2 Several ticked tasks are one batch with one Undo; an undated task writes nothing; a repeating task keeps its date and the toast names it; a viewer's task is unchanged (`app/sidebarDrop.test.tsx`)

## 2. Check

- [x] 2.1 The touched vitest suites, `tsc`, eslint, `make i18n-check` and `openspec validate --all --strict`
