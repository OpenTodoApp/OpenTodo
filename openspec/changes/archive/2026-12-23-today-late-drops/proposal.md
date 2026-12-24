# Proposal

## Why

In Today, a late task could not be dragged into the day: dropping it on the Today heading did nothing, and dropping it on Morning or Afternoon gave it the part but left it late (#3487). Upcoming already plans a task for a day when it is dropped there.

## What Changes

- A task dragged from Earlier to a line of Today's own groups is planned for today, with that group's part, in one batch with one Undo.
- A drop on the heading of Today, Morning, Afternoon or This Evening also plans a late task for today. With day parts off, Today's and This Evening's headings take drops too.
- Nothing is dropped into Earlier, and Earlier's rows keep Today's default order.

Unchanged: Upcoming, Blocked, Waiting for a slot and Done today; a series whose today is already one of its records is refused as before. No op field, route, setting or dependency.

Roadmap: none; fixes GitHub issue #3487.

## Capabilities

### Modified Capabilities

- `builtin-view-options`: Manual order of the day takes late tasks.

## Impact

- `web/src/lib/listGroups.ts` (`DaySlot.late`), `web/src/app/task-list/dayOrderDrop.ts`, `web/src/lib/listReorder.ts`, `web/src/lib/undoActions.ts` (`partDropUndoable`) and their tests.
