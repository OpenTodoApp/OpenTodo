## MODIFIED Requirements

### Requirement: Default reminders through the API, the CLI and agents
`POST /api/v1/tasks` and `PATCH /api/v1/tasks/{id}` SHALL accept the optional query parameter `default_reminder` (`true` or `false`, default `false`); with `true` the server SHALL apply the person's defaults to that write with the same rule as the app, adding the reminder in the same batch with a firing time computed in the person's time zone. The routes keep their policies: they need a signed-in session or a token, and `read` tokens are refused. `ot add` and `ot edit` SHALL send `default_reminder=true` unless `--no-default-reminder` or `--remind` is given, and the browser extension SHALL send it. The MCP and agent write tools that create or schedule tasks SHALL apply the rule for the calling person, and so SHALL these routes when called with an `agent` token, since such writes run through the agent write tools. The importer SHALL apply it to tasks it creates from another app's file (data-import "Default reminders on imported tasks"). CalDAV writes, calendar sync, issue import, the Markdown vault, automation rules and email capture SHALL NOT apply it. The same rule SHALL be implemented in the server and the web app and pinned by shared test vectors.

#### Scenario: CLI add with a due date
- **WHEN** "Tasks with a time" is "10 minutes before" and the user runs `ot add "Dentist" --due tomorrow --time 09:00`
- **THEN** the task has one reminder that fires tomorrow at 08:50

#### Scenario: Script without the flag
- **WHEN** an integration creates a dated task with `POST /api/v1/tasks` and no query parameter
- **THEN** no default reminder is added

#### Scenario: Agent schedules a task
- **WHEN** an AI agent with an `agent` token uses `schedule_tasks` to give an undated task a time
- **THEN** the task gets the person's default reminder in the same change, attributed to the agent in the task's history

#### Scenario: Unauthenticated request
- **WHEN** a request without a session or token calls `POST /api/v1/tasks?default_reminder=true`
- **THEN** it is refused with 401 and nothing is written

#### Scenario: Invalid flag
- **WHEN** a client calls `PATCH /api/v1/tasks/{id}?default_reminder=maybe`
- **THEN** the request is refused with 400 and the error envelope, and nothing is written

#### Scenario: Calendar client creates a dated task
- **WHEN** a CalDAV client PUTs a new task with a due date and no alarm while a default is set
- **THEN** the task is created without a reminder

#### Scenario: Imported dated task
- **WHEN** "Tasks with a date" is "On the day" and a dated task is imported from a Todoist export
- **THEN** the task gets the default reminder
