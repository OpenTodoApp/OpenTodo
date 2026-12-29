# Tasks

## 1. Web app

- [x] 1.1 `useLineTokens` (parse, dismissals, Backspace highlight, suggestions, chips, input) and tints in `LineField`. Verify: `npx vitest run src/app/task-detail/subtasks.test.tsx`.
- [x] 1.2 The detail panel's "Add subtask", the list's add-subtask line and "Add task below" use it; `createSubtask` and `createTaskAfter` take the parsed input; the list's lines load with the first one (`task-list/AddLine.tsx`, `SubtaskInput.tsx`, preloaded on idle) to keep the first load in budget. Verify: `make bundle-budget`, `npx vitest run src/app/task-detail src/app/addBelow.test.tsx src/app/quickadd`, `npm test`, `npm run build`.

## 2. Checks

- [ ] 2.1 In a project at 1280 and 390 px, light and dark: press `a` on a task and type `Book hotel tomorrow p1 #Work`: `tomorrow` and `p1` are tinted, two chips show, `#Work` stays plain with the note "A subtask stays in its parent’s project"; Enter adds "Book hotel #Work" under the parent, due tomorrow, P1. `make shots`. (Seen in Storybook, `Screens/Task row` Adding subtask and Adding below; the full app still to check.) Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 3. Docs and release

- [x] 3.1 Docs on quick add name the add lines. Verify: `make docs`, `make docs-check`.
- [x] 3.2 Changelog fragment `changelog.d/Changed/subtask-line-tokens.md`.
