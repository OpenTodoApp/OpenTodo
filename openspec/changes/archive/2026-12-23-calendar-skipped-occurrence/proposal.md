# Proposal

## Why

In the calendar, "Move to Trash" on a moved or edited occurrence of a repeating task seemed to complete it (#3489). Deleting an open occurrence writes a skip, never a deletion (series-exceptions D3), and with completed tasks shown the calendar drew the skipped record struck through like a done task. The toast said "moved to the Trash" and offered Show Trash, where the task is not. Lists already leave skipped records out, as Completed and Done today do.

## What Changes

- The calendar (Day, Week, Month, Plan) draws a skipped occurrence record only with completed tasks shown, marked Skipped instead of struck through; Reopen brings it back open and clears the skip (also in lists and the agent tools).
- Move to Trash on open occurrences only says "1 occurrence skipped" with Undo, and does not offer Show Trash.

Unchanged: deleting an open occurrence still writes the skip; done occurrences still show with completed tasks; projections keep their menu. No op field, route, setting or dependency.

Roadmap: none; fixes GitHub issue #3489.

## Capabilities

### Modified Capabilities

- `action-menus`: a skipped occurrence reads as skipped in the calendar and can be reopened.

## Impact

- `web/src/lib/calendar.ts` (`calendarTasks`), `web/src/lib/bulk.ts`, `web/src/app/bulk/BulkActions.tsx`, `web/src/app/calendarTaskMenu.test.tsx`.
