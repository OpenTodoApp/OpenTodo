# Proposal

## Why

Since #3326 a subtask's line is read with quick-add syntax when it is added, but the line shows nothing while you type: no tint, no chip, no suggestion list, so you learn what was understood only after Enter, and a word read by mistake cannot be kept as text. New label names, reminders, links, time spent and `&name` assignees are not read, and a `#name` silently stays in the title. The list's "Add task below" line, which shares the subtask line's field, reads nothing at all (GitHub issue #3529).

## What Changes

- **The add lines read the line like quick add.** The detail panel's "Add subtask" field, the list's add-subtask line (`a`, Add subtask in the row menu, the "Add a subtask" line under a parent's subtasks) and the "Add task below" line parse the line with the quick add parser and the device's options: dates and times, deadline, start, priority, labels, estimate and time spent, energy, recurrence, reminders, links and `&name` assignees.
- **Same tints and chips.** Each recognised span is tinted in the field and one dismissible chip per attribute shows under it, as under the title editors; Backspace at a token and the chip's × keep the words as text. `@`, `&`, `~` and `!` offer their suggestions.
- **The project stays the parent's.** A subtask lives in its parent's project and a task added below another in that task's list, so a `#name` is not read: it stays in the title, untinted, with no suggestion list, and one note under the field says why ("A subtask stays in its parent’s project", "Stays in the project of the task above").
- **Typed attributes override the defaults**: a subtask still defaults to priority 4 and no date.
- With parsing off on the device the lines stay plain title fields, as quick add does.

Out of scope: the quick add line's tool buttons (calendar, priority, project, label), notes, voice and pasted files on these lines; parsing pasted lists (a pasted list still becomes one subtask per line, unparsed).

Roadmap: none; builds on the shipped `subtask-quick-add` (#3326), whose read-on-Enter (`createSubtaskFromLine`) this replaces.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subtasks`: "Create subtasks" (the lines parse the line).
- `manual-ordering`: "Add a task below another" (the line parses the line).

## Impact

- `web/src/app/quickadd/lineTokens.tsx` (new: the parse, tints and chips of an add line), `web/src/app/LineField.tsx` (tints in its copy), `web/src/app/task-list/AddLine.tsx` and `SubtaskInput.tsx` (the list's lines, loaded on first use), `web/src/app/task-list/TaskListRow.tsx`, `web/src/app/task-list/SiblingInput.tsx`, `web/src/app/ParseChips.tsx` (the chip's × keeps its size on a touch screen), `web/src/app/task-detail/Subtasks.tsx`, `web/src/lib/ops.ts` (`createSubtask` takes the parsed input; `createSubtaskFromLine` goes), `web/src/lib/noteTasks.ts` (its `projects` option goes with it), `web/src/lib/createAfter.ts`, tests, `docs/` on quick add.
- No op, field, route, setting or dependency: the subtask is created by the existing creation operation with fields it already has, offline first.
