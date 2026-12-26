## Why

People break a larger piece of work into subtasks and track time on each, but the parent shows only its own entries, so there is no way to see how long the whole took (GitHub issue 3607).

## What Changes

- A task's Time entries show "With subtasks" under the total, when any of its subtasks at any depth has entries: the task's own time plus theirs, completed subtasks included, deleted ones left out.
- No setting: the line is extra and changes nothing else. Rows, estimates, Statistics, filters and exports keep counting each entry once, on its own task.

## Capabilities

### Modified Capabilities
- `time-tracking`: Time tab and manual entries.

## Impact

`web/src/lib/timeEntries.ts` (`subtreeIds`, `useSubtaskEntries`), `web/src/app/task-detail/TimeTab.tsx`, one string in every catalog, docs/time-tracking.md. Local only, no schema or server change.
