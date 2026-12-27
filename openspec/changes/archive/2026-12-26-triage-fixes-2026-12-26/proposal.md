## Why

Reports from the 26 December triage. `ot add --done` sends a task with `completed_at` in one request, which the server refuses for an agent token, so an assistant cannot log a win from the CLI (#3648). `ot list --project` refuses `--completed` and `--all`, so checking a project's completed tasks needs a date range (#3649). `ot` cannot record a task done on an earlier day, and an agent token's PATCH of `completed_at` on a completed task is accepted and changes nothing (#3646).

## What Changes

- `ot add --done` with an agent token creates the task open and completes it in a second request; with any other token it stays one request.
- `ot list --project` combines with `--completed` or `--all`.
- `ot done --completed-at` completes on a past day or time and corrects a completed task's time; refused for an open repeating task and for an agent token.
- The agent PATCH refuses a `completed_at` on a completed task (403) instead of dropping it.

## Impact

- CLI: `internal/cli/cmd_tasks.go`, `cmd_tasks_state.go`, `list_filters.go`, `subtasks.go`.
- Server: `internal/httpapi/agent_rest.go` (agent task PATCH).
- No op, route, setting or dependency.
