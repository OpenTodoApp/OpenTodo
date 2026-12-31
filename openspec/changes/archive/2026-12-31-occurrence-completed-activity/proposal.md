## Why

Completing a repeating task writes an occurrence record that is created already completed. Its activity read "created the task", so the record on the Completed page showed no completion time (#4203).

## What Changes

- An occurrence record (a task with `series_id`) whose creating write also sets `completed_at` derives a `completed` event, on the server and the device alike (shared fixture case).

## Impact

- `internal/activity/activity.go`, `web/src/lib/activity.ts`, `internal/activity/testdata/activity_fixture.json`.
