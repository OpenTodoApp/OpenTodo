## ADDED Requirements

### Requirement: Needs a next action setting
A project SHALL have an additive boolean field `no_next_action`, false by default, shown as the setting "Needs a next action", which is on while the field is false. While it is off, the project follows method-views "Projects that need no next action are not flagged"; its tasks are listed, counted, dated and reminded exactly as before.

Sync and storage:
- It SHALL be written as an ordinary project operation, applied locally at once (offline too), synced to every member of a shared project, and converge by last-writer-wins.
- A missing value SHALL read as false. It is not user-written content and is never encrypted.
- It SHALL be included in the JSON export.

Where it is set:
- The project menu (page header, sidebar and the All projects row menu) SHALL offer "Needs a next action" as a check item. In `lists` mode it SHALL be shown only while the setting is off.
- The command palette SHALL offer "Doesn't need a next action" or, while it is off, "Needs a next action" for each project.
- The Loop home's Place move SHALL offer "Doesn't need a next action" on each project it lists.
- Each choice SHALL write one operation and offer Undo. In a shared project only those who may change the project's other fields (owner and admins) SHALL be offered it.

Through the API:
- The `projects` collection SHALL accept `no_next_action` on create and patch under the same authentication and role rules, refusing a value that is not a boolean with `400 invalid_input`, and every representation SHALL carry it (`false` when unset).
- The agent tools' `update_project` SHALL accept it, and project output SHALL carry it.

#### Scenario: Turn it off from the project menu
- **WHEN** the owner of "Family" unchecks "Needs a next action" in its menu while offline
- **THEN** one operation is written, a toast offers Undo, "Family" leaves Place at once, and the change reaches the other members after the next sync

#### Scenario: An editor
- **WHEN** an editor of the shared project "Family" opens its menu
- **THEN** "Needs a next action" is not offered

#### Scenario: Refused over REST
- **WHEN** a client patches a project with `{"no_next_action": "yes"}`
- **THEN** the server answers `400 invalid_input` and nothing is written

#### Scenario: Without authentication
- **WHEN** a request patches `no_next_action` without a session or token
- **THEN** the server answers `401` and nothing is written

#### Scenario: Through the agent tools
- **WHEN** an assistant calls `update_project` with `no_next_action: true` for "Family"
- **THEN** the field is written as one operation and `list_projects` returns `no_next_action: true` for it
