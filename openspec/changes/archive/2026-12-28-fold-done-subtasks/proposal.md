## Why

A task with a long checklist lists every completed subtask, crossed out, among the open ones, so the open items get lost (GitHub issue #3805). A task opens from many places (Today, the calendar, search), so following one list's display options would be inconsistent; folding them always is simpler.

## What Changes

- In the task panel, the task page and an expanded row, completed subtasks fold into one line "2 completed · Show" after the checklist. Show lists them in place; Hide completed folds them again.
- A subtask ticked while shown stays in view until the task is shown again. The heading's count is unchanged. Nothing is stored.

## Impact

- `web/src/app/task-detail/Subtasks.tsx`, two new strings in every catalog. No data or server change.
