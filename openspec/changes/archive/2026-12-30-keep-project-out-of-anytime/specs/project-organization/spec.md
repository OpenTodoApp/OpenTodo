## ADDED Requirements

### Requirement: Keep a project out of Anytime
A project SHALL have an additive boolean field `out_of_anytime`, false by default, shown as the setting "Show in Anytime", which is on while the field is false. While the field is true for a project or for any project above it, Anytime SHALL leave out the project's tasks, open and completed. The tasks SHALL be unchanged and SHALL be listed, counted, dated, searched and reminded everywhere else as before: in the project, in Today and Upcoming by their dates, in Someday, labels, saved views and Assigned to me. A deleted project SHALL NOT decide for the projects that were under it.

Sync and storage:
- It SHALL be written as an ordinary project operation, applied locally at once (offline too), synced to every member of a shared project, and converge by last-writer-wins.
- A missing value SHALL read as false. It is not user-written content and is never encrypted.
- It SHALL be included in the JSON export.
- What Anytime leaves out SHALL be derived from the synced rows without any write, so every device agrees once it has synced. The app, the assistant tools and `ot` SHALL use one rule, checked by one shared set of test vectors.

Where it is set:
- The project menu (page header, sidebar and the All projects row menu) SHALL offer "Show in Anytime" as a check item in every mode, and the command palette SHALL offer the same item on a project's page. In a shared project only those who may change the project's other fields (owner and admins) SHALL be offered it.
- Each choice SHALL write one operation and offer Undo.
- In a sub-project that is out of Anytime through a project above it, the item SHALL be unchecked and disabled, and SHALL name that project.

Through the API:
- The `projects` collection SHALL accept `out_of_anytime` on create and patch under the same authentication and role rules, refusing a value that is not a boolean with `400 invalid_input`, and every representation SHALL carry the project's own value (`false` when unset).
- The assistant tools' `update_project` SHALL accept it, and project output SHALL carry it. `ot project edit` SHALL set it with `--no-anytime` and clear it with `--anytime`.
- `list_tasks` with `view: "anytime"` and `ot list --anytime` SHALL leave those tasks out, unless the call names a project, whose own undated tasks SHALL then be listed.

#### Scenario: A shopping list
- **WHEN** the user unchecks "Show in Anytime" in the menu of "Shopping", which has a section for each store and only undated items, while offline
- **THEN** one operation is written, a toast offers Undo, Anytime lists none of its items at once, and "Shopping" still lists them all

#### Scenario: Sub-projects follow
- **WHEN** "Shopping" is out of Anytime and holds the sub-project "Bakery" with the undated task "Bread"
- **THEN** Anytime does not list "Bread", nothing was written on "Bakery", and the menu of "Bakery" shows "Show in Anytime" unchecked and disabled, naming "Shopping"

#### Scenario: A date still counts
- **WHEN** an item of "Shopping" gets a date of today while the project is out of Anytime
- **THEN** Today lists it as any other task

#### Scenario: An editor
- **WHEN** an editor of the shared project "Shopping" opens its menu
- **THEN** "Show in Anytime" is not offered

#### Scenario: Concurrent changes
- **WHEN** one device unchecks "Show in Anytime" while another, offline, renames the project
- **THEN** both changes are kept on every device after they sync

#### Scenario: Refused over REST
- **WHEN** a client patches a project with `{"out_of_anytime": "yes"}`
- **THEN** the server answers `400 invalid_input` and nothing is written

#### Scenario: Without authentication
- **WHEN** a request patches `out_of_anytime` without a session or token
- **THEN** the server answers `401` and nothing is written

#### Scenario: Through the assistant tools
- **WHEN** an assistant calls `update_project` with `out_of_anytime: true` for "Shopping", then `list_tasks` with `view: "anytime"`
- **THEN** the field is written as one operation, the list has none of the tasks of "Shopping", and the same call with its `project_id` lists its undated tasks
