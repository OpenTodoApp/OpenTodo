# Proposal

## Why

A project's list shows subtasks at every depth with fold arrows. Elsewhere the tree stops early ([#4307](https://github.com/OpenTodoApp/OpenTodo/issues/4307); Factory OT-1868):

- **Today** with Nest subtasks adds a Today task's undated and later subtasks as context, but only its direct ones: a subtask of a subtask is missing.
- **A task's Subtasks** (panel, task page, phone task page, expanded row) list only direct subtasks; a deeper level shows as a count, and can't be seen or ticked there.

Someone who breaks work down more than one level loses part of it in the two places they look at most.

## What Changes

- **Today's context at every depth.** Under a contextual subtask, its own open undated or later subtasks show as contextual rows too, indented, with the project tree's fold arrow and per-device fold. A task that is in Today itself keeps its own row, as before.
- **Fold arrows in a task's Subtasks.** A subtask that has subtasks gets a fold arrow before its checkbox, folded each time the task is shown; opening it lists its subtasks under it, indented, with the same row, at every depth.

Not **BREAKING**: no op field, route, setting, environment variable or dependency; nothing is stored.

Out of scope: the native iPhone and Android task sheets (they keep direct subtasks, each opening its page), Upcoming's membership, moving deeper subtasks by handle in the Subtasks list.

Roadmap: none (a small evolution of subtasks from a user ask; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `builtin-view-options`: "Nest subtasks in Today and Upcoming" shows context at every depth.
- `subtasks`: a new requirement "Subtasks at every depth in a task's Subtasks".

## Impact

`web/src/lib/listGroups.ts` (Today's context), `web/src/app/task-detail/Subtasks.tsx`, docs/arrange-built-in-views.md, docs/subtasks.md, locales.
