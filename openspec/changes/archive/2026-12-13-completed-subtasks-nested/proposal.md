## Why

With "Show completed tasks" on, a project's Completed group lists every completed subtask as a row of its own, at the same level as the top-level tasks, newest first. A project with many tasks and subtasks (an import from Microsoft To Do, GitHub issue #2736) fills the group with rows like "Buy tape" whose task you can't tell, while the open part of the same list nests subtasks under their parent.

## What Changes

- In a project's Completed group, a completed subtask whose parent is also completed is listed under its parent, indented, and folds with it as in the open list; the subtasks under a parent keep the subtasks' order.
- The group's top level stays newest first by each task's own completion; a parent brings its completed subtasks with it.
- A completed subtask whose parent is still open stays a row of its own and names its parent, as a subtask out of its tree does elsewhere ("In Pack boxes").
- The heading still counts every completed task in the group.

Out of scope: an option to hide completed subtasks from the group (it would need a new synced display option, a new op field); the board's Completed column (cards have no subtasks) and the sidebar's Completed view, which keep their flat rows; the native shells' project lists.

## Capabilities

### New Capabilities

### Modified Capabilities
- `task-list-presentation`: subtasks nested in a project's Completed group.

## Impact

Web only: `lib/listGroups.ts` (`completedRows`), the list model, the Completed group of `ListGroups` (web and phone). No data change.
