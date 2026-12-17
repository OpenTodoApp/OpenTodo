## ADDED Requirements

### Requirement: Task creator in the REST API
Task JSON (lists, single reads, write responses) SHALL carry `created_by`, the account id of whoever created the task, null or absent when unknown. A task created through `POST /api/v1/tasks` SHALL record the caller. A create SHALL accept in `created_by` only null or the caller's own id, and a PATCH only the stored value, both ignored; any other value SHALL be refused with 400 `invalid_input` and nothing written. The occurrence and split routes SHALL refuse it in their changes.

#### Scenario: Created through the API
- **WHEN** a script POSTs `{"title": "Bread", "project_id": "<shared project>"}` with Ben's token
- **THEN** the response and every member's `GET /api/v1/tasks?project_id=<shared project>` carry `created_by` Ben's id

#### Scenario: Claiming another creator
- **WHEN** a script POSTs a task with `"created_by": "<another account>"`, or PATCHes an existing task's `created_by`
- **THEN** the response is 400 `invalid_input` and nothing is stored

#### Scenario: Anonymous request
- **WHEN** the same request is sent without credentials
- **THEN** the response is 401 `unauthorized`
