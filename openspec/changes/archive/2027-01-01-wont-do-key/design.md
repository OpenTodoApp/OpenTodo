# Design

## D1. `w`, in lists and on the task page

`w` is in no scope of the registry, Vim keybindings included, so it adds no conflict. It is the first letter of the action in English, as `c` is for Complete. `list.wont-do` (scope list) and `task.wont-do` (view task) call the action the row menu and the bulk bar already use, so the batch, the subtasks rule, the toast and Undo are the ones of Won't do.

## D2. Toggle only its own state

`w` on a Won't do task reopens it, as `c` reopens a completed one. On a task completed as done it does nothing rather than turn a done task into a dropped one by a stray key.

## Data model

None: the action writes the existing `completed_at` and `skipped` fields.

## Interface budget

No new chrome; one registered shortcut with no conflict, shown in the menus' existing hint slot.
