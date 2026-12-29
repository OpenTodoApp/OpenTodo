## Why

People split a larger piece of work into subtasks, several levels deep, and estimate each one, but the parent says nothing about the whole: there is no way to see how much estimated work a task holds or how much of it is left (GitHub issue 3787, from discussion 2754). Tracked time already has its "With subtasks" total (subtask-time-total); estimates have none.

## What Changes

- A task's Subtasks heading shows, after "2 of 5", what its subtasks at every depth are estimated at: "3h 45m estimated", or "3h left of 3h 45m" once some of them are done. Completed subtasks count in the total, not in what is left; deleted ones count nowhere.
- Nothing shows when none of the subtasks has an estimate.
- The task's own estimate stays as set and is not in the sum. No setting, no manual/automatic switch: the calendar, Today's planned total, Statistics, filters and rows keep using each task's own estimate, so nothing is counted twice.

## Out of Scope

- Rolling estimates into the parent's own estimate, or into any total, filter or statistic.
- The list row and the native screens: the line is in the Subtasks heading of the panel, the task page, the phone page and an expanded row (the web engine they share).
- Advances no ROADMAP.md item: an enhancement asked for in discussion 2754, within the rule of enhancements only.
- No new environment variable, no op field, no server change; nothing is **BREAKING**.

## Capabilities

### Modified Capabilities
- `subtasks`: Parent progress.

## Impact

`web/src/lib/subtasks.ts` (`subtaskEstimate`), `web/src/app/task-detail/Subtasks.tsx`, two strings in every catalog, docs/time-tracking.md. Local only. The heading keeps its one row: the interface budget of docs/interface-guide.md is unchanged (no new row of chrome, no new task property, no shortcut).
