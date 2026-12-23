# Proposal

## Why

A new user coming from Things 3 found task menus long and Someday slow to undo (#3503): bringing a task back from Someday takes two steps with the pointer, the task's "…" menu offers Start tracking and Focus on this task with those features off, and every row menu shows Assign, disabled, to someone who shares nothing.

## What Changes

- Picking Someday again in the When editor brings the task back; the row menu offers Bring back from Someday for a parked task; `N` and the palette now give the same step Undo.
- The task's "…" menu hides Start tracking with Time tracking off and Focus on this task with Focus off.
- The row menu leaves out Assign when none of the tasks is in a shared project.

Out of scope: a bottom toolbar for one task (the reporter's idea), Publish task page (public links do not depend on sharing). No op field, route, setting or dependency.

Roadmap: none; GitHub issue #3503.

## Capabilities

### Modified Capabilities

- `action-menus`: task menus offer only what applies.

## Impact

- `web/src/app/bulk/BulkActions.tsx`, `web/src/app/task-detail/TaskActionsMenu.tsx`, `web/src/app/task-detail/WhenControl.tsx`, `web/src/lib/undoActions.ts` (`unparkUndoable`), `web/src/app/undoable.ts`, list shortcuts and the palette, and tests.
