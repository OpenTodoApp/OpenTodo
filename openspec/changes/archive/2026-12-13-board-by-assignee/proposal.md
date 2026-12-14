## Why

A family or a small team shares a project and splits its tasks between people. GitHub issue #2784 asks to see the tasks by assignee, above all on a project's board, and to move a task to another person by moving its card, as a kanban of who does what. Today the board's columns are always its sections (a desk's can also be its request statuses), and assigning means opening each task.

## What Changes

- On a project's board, the project menu's **Columns** choice (until now only on a desk) is offered on any project shared with others, with **Assignee** next to **Sections** (and **Request status** on a desk).
- By assignee, the board shows **Unassigned** first, then one column per member in the project's member order, each with the open top-level cards the sections would show. A drag or `Shift+→`/`Shift+←` onto a person's column assigns the task to them, onto Unassigned takes the assignee off; one step with Undo. These columns have no quick add, do not fold and add no section.
- The choice is a per-device preference per project, like a desk's Columns.
- A keyboard move or a card dropped beside another card on a desk's status board now sets the status too (it used to write the column's key as a section).

Out of scope: Group by Assignee on Today, Upcoming, label pages and saved views (`GroupBy` is shared with saved views and the REST API; a follow-up). Quick add into a person's column with them as the assignee. Reopening a completed card by dropping it on a person's column.

## Capabilities

### New Capabilities

### Modified Capabilities
- `sections-and-boards`: Columns by assignee on a shared project's board.

## Impact

Web only: `lib/desk.ts` (the Columns choices), `lib/listGroups.ts` (`assigneeColumns`), `lib/undoActions.ts` (`assignee:` drops), `BoardView`, the list model, the board's moves and drag, the project menu. No op schema change: a drop writes `task.assignee_id`, as the assignee picker does, under the same receipt-time membership check. The preference is device-local meta, never synced.
