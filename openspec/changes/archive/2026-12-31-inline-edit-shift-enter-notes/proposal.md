## Why

Shift+Enter starts a new task's notes in quick add, but in a row's title editor (F2) it only saved and opened the details: the same keys did two different things in two similar fields (#4096). pixari chose in Factory (OT-1693): the same gesture, it opens the task's notes.

## What Changes

- In the inline title editor, Shift+Enter saves the title, opens the task and puts the caret at the end of its notes, also when the side panel already shows that task.

## Impact

- `web/src/app/task-list/InlineEditor.tsx`, `web/src/app/task-detail/TaskNotes.tsx` and a one-shot ask in `task-detail/notesFocus.ts`; docs/keyboard.md; spec task-list-presentation.
