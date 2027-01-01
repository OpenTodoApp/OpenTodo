# Proposal

## Why

"Won't do" closes a task without counting it as done, but it is only in the task's ⋯ menu, the row menu and the selection bar. Someone who works from the keyboard has to reach for the mouse each time they drop a task, while completing has `c` ([#4306](https://github.com/OpenTodoApp/OpenTodo/issues/4306); Factory OT-1867).

## What Changes

- **`w` closes as Won't do.** In a task list, `w` closes the selected task, or the ticked tasks, as Won't do, with the same toast and Undo as the menus. On a task page it does the same for the task.
- **`w` again reopens.** On a task closed as Won't do, `w` reopens it. On a task completed as done, a read-only task or a contextual row, it does nothing.
- **Shown where it is done.** The key is in the cheat sheet and beside Won't do in the row menu and the task menu, and it goes off with the other single keys.

Not **BREAKING**: no op field, route, setting, environment variable or dependency.

Out of scope: the native lists' own keys, Vim mode changes (`w` is free there too), a key for Skip (it has Shift+K).

Roadmap: none (a small evolution of Won't do from a user ask; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `keyboard-shortcuts`: a new requirement "Won't do key".

## Impact

`web/src/lib/shortcuts.ts` (two registry entries), the list and task page key handlers, the row and task menus' hints, docs/keyboard.md, docs/wont-do.md, locales.
