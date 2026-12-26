## Why

Reports from the 26 December triage. `ot add --done` sends a task with `completed_at` in one request, which the server refuses for an agent token, so an assistant cannot log a win from the CLI (#3648).

## What Changes

- `ot add --done` with an agent token creates the task open and completes it in a second request; with any other token it stays one request.

## Impact

- CLI: `internal/cli/cmd_tasks.go`.
- No op, route, server change, setting or dependency.
