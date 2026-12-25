## Why

With Start with Today on, Upcoming lists Today's groups first, but under Manual order their tasks can't be reordered, while Tomorrow's can and Today's own page can (GitHub issue #3429, reported on Discord). Manual order should mean the same thing everywhere on the page; the day order is already one list shared by Today and Upcoming.

## What Changes

- Upcoming's Today groups (Today, Morning, Afternoon, This Evening, and the groups of another grouping chosen for Today except Project) take the day order's drop line, keyboard moves and row-menu moves.
- Under Upcoming's Manual order, those groups list their tasks in the day order.
- A line there writes today's date for a task from another day, and the group's part of the day, as a line in Today does.
- Earlier, Blocked, Waiting for a slot and part-of-the-day headings keep taking no line; a drop on a group without a line still only moves the task to today.

## Capabilities

### Modified Capabilities
- `builtin-view-options`: "Manual order of the day" covers Upcoming's Today groups.
- `upcoming-start-with-today`: Upcoming's Today groups take a line under the day order.

## Impact

`web/src/lib/listGroups.ts` (slots and order of Upcoming's Today groups), `web/src/app/task-list/dayOrderDrop.ts` and `web/src/lib/listReorder.ts` (a line in another group that writes nothing is refused). No new field, no op change. Native shells get it through the shared list engine.

Out of scope: drops on part-of-the-day headings in Upcoming; Upcoming's Today grouped by Project. Advances no ROADMAP.md item (a fix).
