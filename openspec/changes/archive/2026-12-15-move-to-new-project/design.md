## Context

Every picker is a combobox that can offer "Create “query”" when nothing matches the typed text exactly (`onCreate`), as Labels and Copy subtasks do. A move to an existing project goes through the review of "Moves and assignments are reviewed first"; Copy subtasks already creates a project and its tasks in one batch.

## Decisions

### D1. Create and move in one batch

`moveToNewProjectUndoable` plans the project (`planProject`: top level, current workspace, a palette colour, placed last) and the moves (`planMove` to it, as the Inbox-aware move does) and applies them as one `applyBatch`. Undo trashes the new project and puts every task back; the toast reads "Moved to <name>".

### D2. No review for a new project

The review exists to show what a move into a shared project or across workspaces changes. A project made in the same step is empty and shared with nobody, so the move is applied at once, like a move from Process.

### D3. Where it is offered

The task menu's Move to project picker (a selection, or one task through its row menu) and the Process mode's Move picker on a wide screen (`ProjectPickerField` takes an optional `onCreate`). Other project fields (the share capture, rule and import targets, the new-project parent) do not pass `onCreate` and are unchanged.

### D4. No parent choice

The issue asks to optionally pick a parent. That needs a second step in a one-field picker; it is left out, and the project can be moved under another one afterwards from its menu.

## Data model

None: a project create and task moves through `applyBatch`, offline and convergent like any create and move.

## Interface budget

One more row ("Create “…”") in a picker while the typed text matches no project. No chrome.
