# Spec Delta

## MODIFIED Requirements

### Requirement: What the switch hides
While a project is kept away, every assistant surface SHALL behave as if the project and its sub-projects did not exist. The assistant surfaces are the MCP tools, resources and prompts whatever the token's scope, the in-app assistant's reads and context, the agent REST routes, and every REST read made with a `read` or `agent` token. Sessions and `full`, `admin` and `app` tokens on the ordinary REST routes, CalDAV, calendar feeds, webhooks, public links, the digest and sync SHALL be unaffected.

#### Scenario: Hidden from every read
- **WHEN** "Client X" is kept away and an assistant with a `read` token calls `list_projects`, `search_tasks` with a word from one of its titles, `today_summary` and reads `opentodo://projects/<client-x>`
- **THEN** the project is not listed, the search finds nothing in it, the counts leave its tasks out, and the resource read is a `-32002` resource-not-found error

#### Scenario: Write refused as not found
- **WHEN** an allowed assistant calls `complete_tasks` with a task id of "Client X" and a task id of "Home"
- **THEN** the result is the tool error `not_found` listing the "Client X" id and nothing is changed, "Home" included

#### Scenario: Create into an excluded project
- **WHEN** an allowed assistant calls `create_tasks` with `project_id` of "Client X"
- **THEN** the result is the tool error `not_found` naming that project id and no task is created

#### Scenario: Ordinary clients unaffected
- **WHEN** the same user lists tasks with a `full` token on `GET /api/v1/tasks`, syncs a phone and opens the project in Apple Reminders over CalDAV
- **THEN** every one of them shows the project and its tasks as before

#### Scenario: Switch turned off again
- **WHEN** the owner switches it off
- **THEN** the next assistant request sees the project and its tasks again, with nothing to re-sync

## ADDED Requirements

### Requirement: What an assistant surface leaves out
On an assistant surface, the tasks, sections, comments, attachments, time entries, custom fields, counts and names of a kept-away project and its sub-projects SHALL be left out of every result, search and view count, `today_summary` included. A write that names one of their entities, creates into one of them, or moves a task into or out of one SHALL fail as `not_found` (or `-32602`), like a deleted or foreign entity, and change nothing.

#### Scenario: Move out of a kept-away project
- **WHEN** an allowed assistant calls `move_tasks` to move a task of "Client X" to "Home"
- **THEN** the result is the tool error `not_found` naming that task and nothing is moved

#### Scenario: Custom field of a kept-away project
- **WHEN** "Client X" has a custom field "Budget" and an assistant lists the fields it can see
- **THEN** "Budget" is not listed

### Requirement: Kept-away projects in REST reads with read and agent tokens
A REST read made with a `read` or `agent` token, personal or issued to an AI app through OAuth, SHALL leave kept-away projects and their content out of lists, counts, activity and searches, and SHALL answer 404 `not_found` for any of their entities by id, attachment content included, as for a deleted or foreign entity. The export SHALL refuse such a token with 403 `insufficient_scope` while the account can see a kept-away project. The switch is read per request; nothing is synced.

#### Scenario: Task list with a read token
- **WHEN** "Client X" is kept away and a `read` token calls `GET /api/v1/tasks`
- **THEN** the response leaves out every task of "Client X" and its sub-projects, while a `full` token on the same route lists them

#### Scenario: Entity by id with an agent token
- **WHEN** an `agent` token calls `GET /api/v1/tasks/<id>` or `GET /api/v1/projects/<client-x>` for "Client X"
- **THEN** the response is 404 `not_found`, the same as for an id that does not exist

#### Scenario: Attachments of a kept-away task
- **WHEN** a `read` token calls `GET /api/v1/tasks/<id>/attachments` or `GET /api/v1/attachments/<attachment-id>/content` for a task of "Client X"
- **THEN** both answer 404 `not_found` and no attachment bytes are sent

#### Scenario: Export with a read token
- **WHEN** the account can see a kept-away project and a `read` token calls `GET /api/v1/export`
- **THEN** the response is 403 `insufficient_scope` naming the switch, and a session or a `full` token still exports everything

#### Scenario: Anonymous request
- **WHEN** a request without credentials calls `GET /api/v1/tasks`
- **THEN** the response is 401 `unauthorized`, as before
