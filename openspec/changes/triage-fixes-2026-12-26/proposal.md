## Why

Reports from the 26 December triage. `ot add --done` sends a task with `completed_at` in one request, which the server refuses for an agent token, so an assistant cannot log a win from the CLI (#3648). `ot list --project` refuses `--completed` and `--all`, so checking a project's completed tasks needs a date range (#3649).

## What Changes

- `ot add --done` with an agent token creates the task open and completes it in a second request; with any other token it stays one request.
- `ot list --project` combines with `--completed` or `--all`.

## Impact

- CLI: `internal/cli/cmd_tasks.go`, `list_filters.go`, `subtasks.go`.
- No op, route, server change, setting or dependency.
