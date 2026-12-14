## Why

A repeating task with subtasks worked as a checklist only once (GitHub issue #2953): when it moved to its next occurrence the subtasks stayed completed, so "Weekly review" or "Pack for the gym" had to be unticked by hand each time. pixari chose (2026-12-14) an option per task.

## What Changes

- A per-task option, "Reopen subtasks when it repeats", under the rule in the detail panel (not for habits).
- A new additive task field `reopen_subtasks`, also in `create_tasks` and `update_tasks`.
- Every completion that moves such a series on reopens its completed subtasks in the same batch, on the device and in every server completion path.
- `update_tasks` also accepts `habit_ask` alone (it was left out of the allowed fields in habit-ask-amount).

## Capabilities

### Modified Capabilities

- `recurring-tasks`: recurring checklists.

## Impact

- `internal/sync` (`SubtasksToReopen`, `ReopenedSubtasks`, schema), the server completion callers (`httpapi` PATCH, public links and pages, CalDAV, `agenttools`, `rules` worker and routines).
- `web/src/lib/ops.ts` (`completeTask`, `planReopenSubtasks`), `web/src/app/RecurrenceField.tsx`.
