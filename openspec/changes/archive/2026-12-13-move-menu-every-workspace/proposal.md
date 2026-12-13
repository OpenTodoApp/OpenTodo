## Why

A task's Actions menu (right-click, touch hold, a row's More button, `.` and the selection bar) offers **Move to project** with only the current workspace's projects, while the task's own project picker lists every workspace's (#1662). The two ways to move a task disagree, and moving several tasks to another workspace needs switching workspaces first (GitHub issue #2620).

## What Changes

- Move to project in a task's Actions menu lists every workspace's projects, grouped by workspace with the current one first, each group with its own "No project", as the task's project picker does. With one workspace nothing changes.
- Picking a project of another workspace moves the tasks there, reviewed as any move to a project.
- Picking another workspace's "No project" moves the tasks to that workspace's Inbox at once, with Undo: only their workspace changes (a task leaves its project or its parent); their dates stay.

Out of scope: dropping tasks on another workspace in the sidebar (the sidebar shows one workspace), an "only this workspace" switch, and notes' Move to project. Advances the ROADMAP's workspaces work.

## Capabilities

### New Capabilities

### Modified Capabilities
- `workspaces`: the task's Actions menu offers the same projects as its project picker.

## Impact

Web only: `app/bulk/BulkActions.tsx` (the picker's source and the workspace pick), `lib/bulk.ts` (`MoveTarget.workspace`), `lib/undoActions.ts` (`moveManyUndoable` to another workspace's Inbox). No new op field, no server change.
