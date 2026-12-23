# Proposal

## Why

In the calendar, "Move to Trash" on a moved or edited occurrence of a repeating task seemed to complete it (#3489). Deleting an open occurrence writes a skip, never a deletion (series-exceptions D3), and with completed tasks shown the calendar drew the skipped record struck through like a done task. The toast said "moved to the Trash" and offered Show Trash, where the task is not. Lists already leave skipped records out, as Completed and Done today do.

## What Changes

- The calendar (Day, Week, Month, Plan) never draws a skipped occurrence record, with or without completed tasks shown.
- Move to Trash on open occurrences only says "1 occurrence skipped" with Undo, and does not offer Show Trash.

Unchanged: deleting an open occurrence still writes the skip; done occurrences still show with completed tasks; projections keep their menu. No op field, route, setting or dependency.

Roadmap: none; fixes GitHub issue #3489.

## Capabilities

### Modified Capabilities

- `action-menus`: a skipped occurrence is not shown in the calendar.

## Impact

- `web/src/lib/calendar.ts` (`calendarTasks`), `web/src/lib/bulk.ts`, `web/src/app/bulk/BulkActions.tsx`, `web/src/app/calendarTaskMenu.test.tsx`.
