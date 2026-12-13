## ADDED Requirements

### Requirement: A view's tasks over the API
The API SHALL expose `GET /api/v1/views/{id}/tasks`, answering the tasks a list view matches at the time of the request as `{tasks, warnings}`: each task in the shape of `GET /api/v1/tasks`, ordered by the view's `sort_by` and `sort_dir` with the app's ties (due, priority, position, id) and the view's manual order for `position`, and `warnings` naming unknown labels, projects, fields and workspaces. The server SHALL evaluate the query with the same rules as a device: open tasks only unless the query names a state or the view shows completed matches, tasks of the view's workspace (the default workspace when the view has none), and never tasks of archived projects or graduated habits; "today" is the user's logical today in the time zone their devices last reported. The route SHALL be read-only, writing no operation; a device's change is reflected once it has synced. It SHALL require authentication, SHALL answer 404 `not_found` for an unknown or deleted view, 400 `invalid_input` for a dashboard or a query that no longer parses, 409 `encryption_enabled` for an end-to-end encrypted account, and 403 `token_restricted` for a token limited to workspaces.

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
