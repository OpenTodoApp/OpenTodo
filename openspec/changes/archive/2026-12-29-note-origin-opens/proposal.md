# Proposal

## Why

A task made from a note keeps the note as its origin. The task row's note icon opens the note, but the Origin part in the task panel, and the Origin row on the phone's task page, show the note's title and do nothing when activated ([#4021](https://github.com/OpenTodoApp/OpenTodo/issues/4021), a Discord user's ask). People want to go back to the note, for example to update it after making the task, instead of copying it into a comment that drifts apart from it.

## What Changes

- **The Origin part opens its note.** Activating the origin part of a `note` origin, in the task panel and on the phone's task page, opens the note in the app, the same way the row's note icon does: the note when it is on the device and not in the Trash, otherwise the message "This note is no longer here." No editor opens.

Not **BREAKING**: no op field, entity, migration, setting, environment variable or dependency. Nothing that syncs changes; it works offline.

Out of scope: copying the note into a comment; the native rows, which show the origin as words and open the task, where this part then works.

Roadmap: none (a fix from an issue; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-app`: a new requirement "Note origin opens from the task".

## Impact

`web/src/app/task-detail/Facets.tsx` (the part is no longer fixed for a note origin and opens it through `openNoteOrigin`), and a test in `facets.test.tsx`. Interface budget unchanged: no new part, row, chrome or shortcut.
