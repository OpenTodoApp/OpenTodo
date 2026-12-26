## ADDED Requirements

### Requirement: Recent changes tool

The MCP server SHALL offer every token the read tool `list_activity`, which returns the activity events of the user's tasks and projects (the events of the workspace activity log, derived the same way) newest first, across every workspace the user belongs to or the one named by `workspace`. It SHALL accept `since` and `until` (an RFC 3339 time, or a day `YYYY-MM-DD` in `timezone`, `until` reaching to the end of that day), `project_id` (`inbox` for the Inbox), `kinds` (feed categories, any of them), `by` (`anyone`, `me`, `others`), `limit` (at most 200) and `cursor`. Each event SHALL carry its id, time, kind, category, entity, task and project ids, author id and whether the author is the user; the task title, project name, author name and each changed field with its old and new value SHALL be inside `untrusted_text`, with ciphertext read as the encryption placeholder and strings longer than 500 characters cut. Comment bodies, standalone notes, opaque document fields and time-entry notes SHALL NOT be returned. Events of projects kept away from assistants SHALL never be returned, and a `project_id` naming one SHALL be a not-found tool error. Only scopes the user belongs to SHALL be read, whatever the filters. The tool SHALL write nothing; a device's offline changes appear once it has synced, and events converge with the op log as the activity routes' do. A token limited to workspaces SHALL get `token_restricted`.

#### Scenario: What changed since yesterday
- **WHEN** an assistant calls `list_activity` with `since` set to yesterday's date and the user renamed "Write report" to "Write the report" today
- **THEN** the result lists an `edited` event for that task with the change of `title` from "Write report" to "Write the report" inside `untrusted_text`, and no event older than yesterday

#### Scenario: A kept-away project
- **WHEN** a task was created in a project kept away from assistants
- **THEN** no event of that task or project is listed, and `project_id` naming that project is a not-found tool error

#### Scenario: Another account's data
- **WHEN** another account changes its own tasks
- **THEN** none of those events is listed for the user

#### Scenario: Paging
- **WHEN** there are more events than `limit`
- **THEN** the result has a `next_cursor`, and the next call with it returns the following events with no overlap

#### Scenario: Invalid arguments
- **WHEN** `since` is "yesterday", `kinds` holds "finished", `until` is before `since` or `cursor` was not returned by the tool
- **THEN** the call is refused naming the argument and nothing is read

#### Scenario: Encrypted values
- **WHEN** an encrypted account's task is created
- **THEN** its title in the event reads as the encryption placeholder, never as ciphertext
