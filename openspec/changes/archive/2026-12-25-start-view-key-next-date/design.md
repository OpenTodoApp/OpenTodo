# Design

## D1. The key

Every lower-case `g` letter that reads as "start" or "home" is taken (`g s` Settings, `g h` Updates, `g t` Today). The registry already shifts a letter that is taken (`g Shift+P`, `g Shift+H`), so the start view takes `g Shift+V`: V for view, and the start view is most often one. The conflict test covers it; Vim's `g g` is untouched.

## D2. One way to open the start view

The handler calls `openStartView()` without `replace`, the same function the Tasks space uses: a saved view, a project, a display, the last list used, All workspaces opening Today, and the Inbox when the start view was deleted all behave as they do there. The sidebar space follows the screen opened (keyboard-shortcuts "Go keys choose the sidebar space").

## D3. The next date comes from the batch

`completeUndoable` already plans the roll; the series' own change carries its new `due`. When that change exists and the task had a rule, the result gains `toast`: the label with `describeDue(due).label`. Only the toast and the native answer use it; the history step keeps its label, so "Undo: “Pay rent” completed" stays short. A habit is a repeating task and gets the same words.

## Data model

None.

## Interface budget

No row, control or property is added; one key, registered without a conflict, and one palette command. The toast stays one line: the title is already cut to 50 characters.
