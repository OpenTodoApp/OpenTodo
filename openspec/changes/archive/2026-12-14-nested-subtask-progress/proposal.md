# Proposal

## Why

Subtasks can have subtasks, but a task's checklist lists its subtasks with only their titles: nothing says that one of them holds a checklist of its own, or how far along it is (#2940). A row in a list already shows this as "1/3" with a ring.

## What Changes

- In the Subtasks checklist of the task panel, the task page and a row's details, a subtask with subtasks of its own shows their progress after its title, the same ring and "done/total" a list row shows.

No new op field, route, setting, string or dependency (the label reuses "{done} of {total} subtasks completed").

Roadmap: none; GitHub issue #2940.

## Capabilities

### Modified Capabilities

- `subtasks`: a subtask's own progress in the checklist.

## Impact

- `web/src/app/task-detail/Subtasks.tsx` and its test.
