# The toast after ticking a task names it

## Why

After completing a task the toast says only "Task completed" · Undo. The row has already left the list, so the toast is the only place left that could say which task it was, and it doesn't. It matters most when the tick did not come from looking at the checkbox: the complete key on a selected row, a swipe on the phone, a tick in the calendar or the Daily check. Other single-task steps already name what they touched ("Renamed “Work” → “Office”", "Subtask of “Book flights”", "Removed “{name}”").

## What Changes

- Completing one task names it: "“Pay rent” completed" · Undo (German "„Pay rent“ erledigt"). Reopening one task, written by the same line, names it too: "“Pay rent” reopened".
- The title is the one the row shows (a web address short), cut to 50 characters ending in "…" as the rename and subtask steps cut theirs, so the verb stays in sight; "Untitled" for a task with no title, or whose title this device cannot decrypt (ciphertext is never read out).
- A subtask is named by its own title, a repeating task by the series' title.
- The toast's live region, the undo history and the feedback after Undo ("Undone: “Pay rent” completed.") use the same name, since they all read the step's name.
- Completing several tasks at once keeps its count ("3 tasks completed").
- Two new messages in every catalog.

No new op field, no route, no setting, no environment variable. Not **BREAKING**. ROADMAP.md: none.

Out of scope: the other single-task toasts ("Moved to Trash", "Moved to Someday", "Rescheduled", a board card's "Task reopened"), the Focus screen's "Task completed" heading and the webhook event names.

## Capabilities

### Modified Capabilities

- `undo-history`: "Ticking a task is a step everywhere" names the step after the task.
- `first-run`: the habit tip's scenario quotes the new toast.
- `weekly-review`: the Done step's reopen scenario quotes the new toast.

## Impact

- `web/src/lib/undoActions.ts` (`completeUndoable`, one shared `clip` for the step names that already cut a title), `web/src/locales/*.json`.
- Tests: `web/src/lib/undoActions.test.ts`; the label in `web/src/app/undo.test.tsx`, `undoCoverage.test.tsx`, `moreFeatures.test.tsx`, `review/closeDay.test.tsx`.
- Changelog: `changelog.d/Changed/toast-names-task.md`.
