## MODIFIED Requirements

### Requirement: Flow through the API, agent tools and CLI
The `projects` collection SHALL accept and return `flow_mode` (`parallel`, `sequential` or `area`), and the `sections` collection SHALL accept and return `flow_mode` (`""`, `parallel` or `sequential`), on create and patch, with the same authentication and role rules as their other fields. A value outside the set SHALL be refused with `400 invalid_input` naming the field, and nothing SHALL be written. The sync endpoint SHALL accept any string, so a newer client's value is kept.

The agent tools and MCP SHALL:
- accept `flow_mode` on the project and section create and update tools; their schemas SHALL never list an empty string, so a section that follows the project is written as `project` there (stored as `""`, which they also accept), and a task's subtask flow lists only `parallel` and `sequential`
- return it in project and section output and in the project resources
- offer `available: true|false` on `list_tasks`, evaluated with the same rules and vectors as the web app

The CLI SHALL offer `ot tasks --available` and show a project's flow in `ot projects`.

#### Scenario: Make a project sequential via the API
- **WHEN** a script PATCHes `{"flow_mode":"sequential"}` to a project it may change, with a bearer token
- **THEN** the response is 200 with the value, and devices show the project's later steps waiting after sync

#### Scenario: Invalid value
- **WHEN** a script PATCHes `{"flow_mode":"serial"}` to a project
- **THEN** the response is 400 `invalid_input` naming `flow_mode`, and the project is unchanged

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials PATCHes a project's `flow_mode`
- **THEN** the response is 401 `unauthorized` and nothing is written

#### Scenario: An assistant asks what can be done now
- **WHEN** an MCP client calls `list_tasks` with `available: true` for a sequential project
- **THEN** only the current step's tasks are returned, the same tasks the web app shows undimmed

#### Scenario: A section follows its project through the agent tools
- **WHEN** an agent updates a sequential section with `flow_mode` `project`
- **THEN** the section's `flow_mode` is stored as `""` and it follows the project

#### Scenario: Strict clients accept the tool list
- **WHEN** a client that refuses an empty enum value (Gemini) lists the tools
- **THEN** no tool's schema holds `""` in an enum
