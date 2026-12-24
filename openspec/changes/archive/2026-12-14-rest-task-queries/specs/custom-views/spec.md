## MODIFIED Requirements

### Requirement: A view's tasks over the API
The API SHALL expose `GET /api/v1/views/{id}/tasks`, answering the tasks a list view matches at the time of the request as `{tasks, warnings}`: each task in the shape of `GET /api/v1/tasks`, ordered by the view's `sort_by` and `sort_dir` with the app's ties (due, priority, position, id) and the view's manual order for `position`, and `warnings` naming unknown labels, projects, fields and workspaces. The server SHALL evaluate the query with the same rules as a device: open tasks only unless the query names a state or the view shows completed matches, tasks of the view's workspace (the default workspace when the view has none), and never tasks of archived projects or graduated habits; "today" is the user's logical today in the time zone their devices last reported. The route SHALL be read-only, writing no operation; a device's change is reflected once it has synced. It SHALL require authentication, SHALL answer 404 `not_found` for an unknown or deleted view, 400 `invalid_input` for a dashboard or a query that no longer parses, and 409 `encryption_enabled` for an end-to-end encrypted account. A workspace-limited token SHALL read only its own workspaces, including member names used to match a query. An out-of-scope view SHALL answer 404. Offline changes take effect after sync.

#### Scenario: A companion app shows a view
- **WHEN** a client with a bearer token asks for the tasks of a view `@errands` sorted by due date ascending
- **THEN** the response is 200 with the open errands of the view's workspace, dated ones first by date and undated ones last, none from an archived project

#### Scenario: Completed matches shown
- **WHEN** the view has `show_completed` on and its query names no state
- **THEN** completed matches are listed too, in the view's sort

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials asks for a view's tasks
- **THEN** the response is 401 `unauthorized`

#### Scenario: A dashboard
- **WHEN** a client asks for the tasks of a dashboard
- **THEN** the response is 400 `invalid_input` and the client asks each of its panels instead

#### Scenario: Encrypted account
- **WHEN** an end-to-end encrypted account's client asks for a view's tasks
- **THEN** the response is 409 `encryption_enabled`, since the server cannot read the query

#### Scenario: A restricted token reads a list
- **WHEN** a token for Work requests a list in Work and another in Home
- **THEN** the first returns only Work matches and the second answers 404

#### Scenario: The saved list's workspace is unavailable
- **WHEN** a client evaluates a saved list whose explicit workspace has been deleted or is outside the token's reach
- **THEN** the server answers 404 without widening the list to other workspaces

## ADDED Requirements

### Requirement: Evaluate an unsaved task query
Authenticated clients SHALL be able to POST a non-empty `query` to `/api/v1/tasks/query`, optionally with `workspace_id` and `show_completed`. The response SHALL match a list with the same settings, including warnings and default sort. Omitting the workspace searches every visible workspace. A token SHALL see only its allowed workspaces, including in name lookups. The read creates no operations or view. Changes made offline converge into the results when synced.

#### Scenario: A preview matches the saved list
- **WHEN** a read token previews `available & p1` for Work
- **THEN** tasks and warnings match those of a saved list in Work with that query

#### Scenario: No credentials
- **WHEN** an anonymous client requests a preview
- **THEN** the server answers 401

#### Scenario: Invalid preview
- **WHEN** the query is blank or malformed
- **THEN** the server answers 400 and writes nothing

#### Scenario: Private data
- **WHEN** the workspace is unknown or outside the token's reach
- **THEN** the server answers 404 without resolving the filter

### Requirement: Task placement and availability over REST
Authenticated reads of `GET /api/v1/tasks` SHALL accept an optional `workspace_id` selecting the effective workspace and `include_state=true` requesting `task_state` keyed by returned task ID. State SHALL describe workspace, availability, dependency blocking, sequence waiting and the count of tasks blocked, using visible rows and the user's logical day. The server SHALL use its existing workspace, flow and dependency rules. Task responses SHALL omit dependency, parent and series links to tasks outside a token's workspace limit. This read writes no operations. Offline edits become visible after sync and devices converge through the usual operations.

#### Scenario: Inherited workspace
- **WHEN** a client asks for Work's tasks
- **THEN** the list includes Work's Inbox tasks, their subtasks and tasks of nested Work projects

#### Scenario: Dependencies outside a project filter
- **WHEN** a client requests state for a project and an open prerequisite is visible in another project
- **THEN** the dependent task is blocked and unavailable

#### Scenario: A prerequisite in another readable workspace
- **WHEN** a token can read Work and Personal and a Work task has only one blocker, an open Personal task
- **THEN** the Work task is blocked without a workspace filter and available with `workspace_id` set to Work, provided it is otherwise ready

#### Scenario: Hidden dependency
- **WHEN** a token limited to Work reads a Work task that depends on a personal task outside Work
- **THEN** the personal task ID is absent from the returned dependencies and the hidden task does not affect the reported availability
