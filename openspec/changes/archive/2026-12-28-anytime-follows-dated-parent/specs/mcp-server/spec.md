## MODIFIED Requirements

### Requirement: Open Loops views and the blocked filter
`list_tasks` SHALL accept the views `someday` (open tasks parked in Someday) and `anytime` (open tasks neither scheduled nor parked, as the app's Anytime view lists them), and a boolean `blocked` filter (`true`: only blocked tasks, `false`: only unblocked ones) combinable with every other filter and view; `resources/list` SHALL expose `opentodo://views/someday` and `opentodo://views/anytime` built from the same reads. The membership rules SHALL be those of the app's views, pinned by the shared vectors the app and the server already share, including that a subtask is not in `anytime` while a task above it is planned or blocked (`subtasks` "Subtasks follow their parent in Anytime"), and the results SHALL reflect only what devices have synced.

#### Scenario: Waiting list
- **WHEN** an assistant calls `list_tasks` with `blocked: true` and `project_id` of "Launch"
- **THEN** the result lists the open tasks of "Launch" that wait for an open task, each with `blocked: true` and its `blocked_by`

#### Scenario: Someday view
- **WHEN** an assistant calls `list_tasks` with `view: "someday"`
- **THEN** the result lists the user's open tasks with `start: "someday"` and nothing else, paged like every list

#### Scenario: Invalid view
- **WHEN** `list_tasks` is called with `view: "later"`
- **THEN** the response is a JSON-RPC `-32602` error naming the allowed views

#### Scenario: Subtask of a parked parent
- **WHEN** an assistant calls `list_tasks` with `view: "anytime"` and the undated task "Buy strings" is a subtask of "Learn the cello", parked in Someday
- **THEN** the result does not list "Buy strings", and `get_task` on it still shows no start of its own


#### Scenario: Subtask of a dated parent
- **WHEN** an assistant calls `list_tasks` with `view: "anytime"` and the undated task "Find the receipts" is a subtask of "Tax return", due tomorrow
- **THEN** the result does not list "Find the receipts", and `get_task` on it still shows no due date of its own
