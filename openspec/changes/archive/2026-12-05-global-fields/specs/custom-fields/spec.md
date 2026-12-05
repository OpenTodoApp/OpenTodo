## MODIFIED Requirements

### Requirement: Field definition entity
A field definition SHALL belong to one project, to one workspace (a workspace field, see "Workspace fields"), or to every project of the person (a global field, see "Global fields"), and have a name, a type (`text`, `number`, `date`, `choice`, `link` or `checkbox`), the options of a choice field, a sort position, a creation time and an optional deletion time. Its project, its workspace and its type SHALL NOT change after creation. Definitions SHALL be written as operations, applied locally first so they work offline, and SHALL converge under per-field last-writer-wins. At most 30 live definitions SHALL apply to a project, the global ones, its workspace's and its ancestors' included.

#### Scenario: Add a field offline
- **WHEN** the device is offline and the user adds a number field "Cost" to project "Kitchen"
- **THEN** "Cost" appears at once in the project's task panels and columns, survives a reload, and reaches the project's other devices and members after the network returns

#### Scenario: Concurrent definitions converge
- **WHEN** device A adds "Cost" and device B adds "Client" to the same project offline, and both sync
- **THEN** the project has both fields on every device

#### Scenario: Concurrent rename
- **WHEN** two devices rename the same field offline and both sync
- **THEN** every device shows the name written with the greater timestamp

#### Scenario: Limit
- **WHEN** a project already has 30 live fields and the user or an API client adds another
- **THEN** the addition is refused with a message naming the limit

### Requirement: Values follow the task's project
A task SHALL show and edit the fields that apply to its project only (the global, its workspace's, its ancestors' and its own live definitions). A task in Inbox SHALL show no fields. When a task moves to another project, or its project to another workspace, its values SHALL stay in the data unchanged and SHALL NOT be shown until the task returns to a project the field applies to. Deleting a definition SHALL hide its values without writing to any task. No value is ever repaired or removed by a display rule.

#### Scenario: Move to another project
- **WHEN** a task with Cost 120 moves from "Kitchen" to "Garden", and no field named Cost applies to "Garden"
- **THEN** the panel shows Garden's fields only, the export still carries the value, and moving the task back shows Cost 120 again

#### Scenario: Definition deleted while a value is edited offline
- **WHEN** device A deletes "Cost" while device B sets a task's Cost offline, and both sync
- **THEN** the definition is deleted on both devices, the value is kept in the task's data and not shown, and nothing is lost

#### Scenario: Move a project to another workspace
- **WHEN** "Kitchen", whose tasks hold values of Personal's workspace field "Client", is moved to the workspace "Work", offline
- **THEN** Client disappears from its tasks, nothing is written to them, and the values show again once Kitchen is back in Personal

#### Scenario: A global field follows the project into another workspace
- **WHEN** "Kitchen", whose tasks hold values of the global field "Billable", is moved from Personal to Work
- **THEN** its tasks still show Billable with the same values, and nothing is written to them

## ADDED Requirements

### Requirement: Global fields
A workspace field whose `workspace_id` is `"*"` SHALL be a global field: it SHALL apply to every project that is the person's own, in every workspace, whoever owns the workspace, before the workspace's fields and the project's inherited and own fields, in position order. A project someone else shared with the person SHALL get none of the person's global fields, and SHALL count neither for their names nor for their limit. Only the person SHALL define and change their global fields. A global field SHALL live in the person's personal data: it is written as operations, applied locally first so it works offline, converges under per-field last-writer-wins, and reaches the person's devices only; other people SHALL NOT receive it, and values they hold under it SHALL stay in the tasks' data, hidden for them. A client that knows workspace fields but not global fields SHALL apply a global field nowhere, as for any workspace it does not have. The set of applicable fields SHALL be derived on every device, offline too, identically on device and server.

#### Scenario: A field for every project
- **WHEN** the person adds the checkbox field "Billable" for every project, offline, and has "Kitchen" in Personal and "Office" in Work
- **THEN** tasks in both projects show Billable in the panel, as a column and as a badge at once, `billable = true` matches them, and the field reaches the person's other devices after the network returns

#### Scenario: Listed first
- **WHEN** "Billable" is global, Personal defines "Client" and "Kitchen" defines "Size"
- **THEN** Kitchen's tasks list Billable, then Client, then Size

#### Scenario: A project in a workspace someone else owns
- **WHEN** Bob created the project "Trip" in Alice's workspace Family and has the global field "Billable"
- **THEN** Trip's tasks show Billable to Bob, and Alice does not see it

#### Scenario: A project someone else shared
- **WHEN** Alice shares her project "Garden" with Bob, who has the global field "Billable"
- **THEN** Garden's tasks do not show Billable to Bob, and the REST API refuses a value for it on a Garden task

#### Scenario: Concurrent edits converge
- **WHEN** two of the person's devices rename the global field offline and both sync
- **THEN** every device shows the name written with the greater timestamp

### Requirement: Names and limits across every project
A global field's name SHALL be unique, ignoring case, among the global fields, the fields of every workspace the person owns and the own fields of every project of the person's: adding or renaming one SHALL be refused naming the workspace or the project that uses the name. A workspace field or a project field SHALL NOT take a global field's name; the refusal SHALL say the field is for every project. There SHALL be at most 30 live global fields; adding one SHALL be refused, naming the project, when a project of the person already has 30 applicable fields, and adding a workspace field SHALL be refused when the global and the workspace's fields together reach 30. A clash that arrives through concurrent offline edits SHALL be shown, never repaired.

#### Scenario: Name used by a workspace
- **WHEN** the person adds the global field "client" while Personal defines "Client"
- **THEN** the addition is refused with a message naming "Personal", and focus stays on the name

#### Scenario: Name used by a project
- **WHEN** the person adds the global field "size" while their project "Office" in Work defines "Size"
- **THEN** the addition is refused with a message naming "Office"

#### Scenario: Name of a global field
- **WHEN** the person adds "billable" to the project "Kitchen" or to the workspace Work while "Billable" is global
- **THEN** the dialog refuses it and says the field is for every project

#### Scenario: Limit across every project
- **WHEN** "Kitchen" has 29 own fields and one global field applies, and the person adds another global field
- **THEN** the addition is refused with a message naming the limit and "Kitchen"

### Requirement: Global fields in the Fields dialogs
Settings → Data → Projects SHALL offer a Fields row whose Fields… button opens the dialog of the fields for every project; it SHALL list the global fields and offer add, rename, edit options, reorder and delete with the same rules, offline behaviour and keyboard access as a project's. A workspace's and a project's Fields… dialog SHALL list the global fields first, grouped under "For every project", read-only, with one line saying they are edited in Settings → Data. Renaming a choice option of a global field SHALL rewrite matching values in every project of the person, as ordinary operations; the delete confirmation SHALL count the tasks holding a value in all of them.

#### Scenario: Open the dialog from Settings
- **WHEN** the person opens Settings → Data, offline, and chooses Fields… in the Projects section
- **THEN** the dialog "Fields of every project" opens and adding a field works at once

#### Scenario: Open a project's dialog
- **WHEN** the person opens Fields… on "Kitchen", with the global field "Billable" and Personal's "Client"
- **THEN** Billable is listed first under "For every project", then Client under "From Personal", both without edit, reorder or delete actions, then Kitchen's own fields with their actions

#### Scenario: Rename an option everywhere
- **WHEN** the global choice field "Stage" renames "Ordered" to "On order", and tasks in "Kitchen" (Personal) and "Office" (Work) hold "Ordered"
- **THEN** those tasks are updated to "On order" as ordinary field operations, offline too

### Requirement: Global fields in the API and tools
`POST /api/v1/fields` SHALL accept `"workspace_id": "*"` to create a global field, with authentication required like every fields route and the rules of a workspace field otherwise (both or neither of `project_id` and `workspace_id` refused, `workspace_id` immutable); a name or limit that breaks the rules of every project SHALL be refused with 400 `invalid_input` naming the conflicting workspace or project. The REST API SHALL accept on a task values for the global fields that apply to its project. The assistant and MCP tools SHALL list a project's global fields first, each with the workspace id `"*"`, and accept values for them. The export SHALL carry `"*"`, and importing an export, also into a chosen workspace, SHALL keep a global field global. A token limited to workspaces SHALL read global fields and SHALL be refused with `token_restricted` when it changes one.

#### Scenario: Create a global field via the API
- **WHEN** a script POSTs `{"name":"Billable","type":"checkbox","workspace_id":"*"}` with the person's bearer token
- **THEN** the response is 201 with the field, its `workspace_id` `"*"` and no project, and a task of every project of the person accepts `{"fields":{"<billable-id>":true}}`

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials creates a global field
- **THEN** the response is 401 `unauthorized`

#### Scenario: Name clash
- **WHEN** a script creates the global field "client" while the workspace Personal defines "Client"
- **THEN** the response is 400 `invalid_input` naming "Personal", and nothing is written

#### Scenario: Import into another workspace
- **WHEN** the person imports their own export, which holds the global field "Billable" and its values, into the workspace Work
- **THEN** Billable is restored as a global field and its values show on the imported tasks

#### Scenario: A token limited to a workspace
- **WHEN** a token limited to Work lists fields and then renames "Billable"
- **THEN** the list includes Billable, and the rename is refused with `token_restricted`
