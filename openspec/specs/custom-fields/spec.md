# custom-fields Specification

## Purpose
Lets a project define typed fields (text, number, date, choice, multiple choice, link, checkbox) that its tasks carry as values, so a task can hold a cost, a client or a link that converges per field, filters, exports and shows wherever the task shows.

## Requirements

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

### Requirement: Typed values and their limits
A value SHALL match its definition's type: text of at most 2,000 characters; a finite number; a floating date `YYYY-MM-DD`; a choice equal to one of the options; an `http` or `https` link of at most 2,000 characters; a boolean. Clients, the REST API and assistant tools SHALL refuse a mismatch. The server SHALL refuse any value that is not null, a string, a finite number or a boolean, and SHALL NOT check it against the definition, so a value and its definition may arrive in any order.

#### Scenario: Number refused in the panel
- **WHEN** the user types `abc` into the "Cost" editor
- **THEN** the panel shows an inline error and writes nothing

#### Scenario: Choice outside the options
- **WHEN** an API client patches a choice field with a value that is not one of its options
- **THEN** the response is 400 `invalid_input` naming the field and nothing changes

#### Scenario: Value that no longer matches its definition
- **WHEN** a device receives a string value for a field whose definition says `number`
- **THEN** the task shows the value as text marked as not matching the type, and the next edit on this device replaces it with a number

### Requirement: Values converge per field
A task SHALL carry its values in a `fields` map keyed by definition id, where each entry is its own operation. Entries SHALL be editable offline. Two devices editing different fields of one task SHALL both keep their edit; the same field edited on two devices SHALL resolve by last-writer-wins for that field alone. A null value SHALL clear the field.

#### Scenario: Different fields on two devices
- **WHEN** device A sets "Cost" to 120 and device B sets "Client" to "Acme" on the same task, both offline, and both sync
- **THEN** every device shows Cost 120 and Client Acme

#### Scenario: Same field on two devices
- **WHEN** device A sets "Cost" to 120 and device B sets it to 150, both offline, and both sync
- **THEN** every device shows the value written with the greater timestamp and the task's other fields are untouched

#### Scenario: Clear a value
- **WHEN** the user clears "Client" on a task
- **THEN** the task shows the field as empty on every device after sync, and the export shows `null` for it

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

### Requirement: Managing definitions
The project menu SHALL offer "Fields…", a dialog that lists the project's live definitions and lets the user add one (name, type, options for a choice), rename it, edit its options, reorder it and delete it after a confirmation stating how many tasks hold a value. Whoever may edit the project's tasks (editor and above) SHALL be able to manage its definitions; viewers SHALL see values only. Names SHALL be unique within a project ignoring case. Every action SHALL be reachable with the keyboard.

#### Scenario: Add a choice field
- **WHEN** the user adds "Status" of type choice with options "Quote", "Ordered" and "Done"
- **THEN** every task of the project offers those three options in its panel and the field appears as a column and a badge

#### Scenario: Duplicate name
- **WHEN** the user adds a field named "cost" to a project that already has "Cost"
- **THEN** the dialog refuses it and keeps focus on the name

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens the project menu
- **THEN** "Fields…" is not offered, and the viewer sees values in panels, badges and columns

#### Scenario: Rename an option
- **WHEN** the user renames the option "Ordered" to "On order"
- **THEN** tasks of the project that held "Ordered" are updated to "On order" on this device as ordinary field operations, so they converge like any edit

### Requirement: Fields in the detail panel
The detail panel SHALL show a "Fields" group with one row per live definition of the task's project, in position order, each with an editor for its type: a text input, a number input, the app's date field, a choice picker, a link input that also opens the link, and a switch. An empty value SHALL read as empty, not as a default. Edits SHALL be ordinary operations applied at once. The group SHALL be absent when the project has no fields.

#### Scenario: Edit a number
- **WHEN** the user enters 120 in "Cost" and presses Enter
- **THEN** the task holds the number 120, shown with the browser locale's digit grouping, and the value is on the user's other devices after sync

#### Scenario: Open a link
- **WHEN** a task holds `https://example.com/quote.pdf` in a link field
- **THEN** the row shows the link text and an action that opens it in a new tab without passing a referrer

#### Scenario: Keyboard
- **WHEN** the panel is open and the user tabs into the Fields group
- **THEN** each editor is reachable in order and a choice picker opens with Enter or Alt+Down

### Requirement: Columns layout in the list view
In a project whose definitions are not empty, the list view SHALL offer a columns layout on wide screens: one column per live definition after the title, a header row with the names, values rendered read-only per type, rows otherwise behaving as list rows (selection, keyboard, Enter opens the panel). The choice SHALL be remembered per project per device and SHALL NOT be synced. Below 768 px the layout SHALL not be offered and badges SHALL be shown instead.

#### Scenario: Switch to columns
- **WHEN** the user enables columns in "Kitchen", which defines Cost and Status
- **THEN** rows show a Cost and a Status cell under a header row, and the same project opens in columns on the next visit on this device only

#### Scenario: Narrow screen
- **WHEN** the same project is opened at 390 px
- **THEN** rows show the values as badges and no header row

### Requirement: Field terms in queries
A term `name cmp value` SHALL match tasks holding a value under a live definition of that name (ignoring case, in any project the user sees) that satisfies the comparison for the definition's type: numbers numerically; dates with the date grammar; text, link and choice with `=` only, ignoring case; checkbox with `= true` or `= false`. `no name` SHALL match tasks of a project defining that field with no value. An unknown name SHALL warn and match nothing. Evaluation is on the device.

#### Scenario: Numeric comparison
- **WHEN** the user enters `cost > 100`
- **THEN** open tasks whose Cost is greater than 100 are listed, in every project that defines a field named Cost

#### Scenario: Text equality
- **WHEN** the user enters `client = "Acme"`
- **THEN** open tasks whose Client equals Acme in any letter case are listed, and `client > "A"` is rejected with a message that text fields support `=` only

#### Scenario: Empty value
- **WHEN** the user enters `no cost`
- **THEN** open tasks of projects that define Cost and have no value for it are listed

#### Scenario: Unknown field
- **WHEN** the user enters `budget > 10` and no project defines "Budget"
- **THEN** the query runs, lists nothing, and shows the warning that no field is named "budget"

### Requirement: Fields API
The API SHALL expose `/api/v1/fields` with list, get, create, patch and delete following the collection conventions: authentication required, soft delete, write-through to the operation log, unknown fields rejected. Create SHALL require a name, a type and an existing, non-deleted `project_id`; `type` and `project_id` SHALL be immutable. Tasks SHALL accept a `fields` object keyed by definition id in create and patch, validated against the definitions, and SHALL return it in reads.

#### Scenario: Create a field via the API
- **WHEN** a script POSTs `{"name":"Cost","type":"number","project_id":"<project>"}` with a bearer token
- **THEN** the response is 201 with the field including `id`, `position` and `created_at`, and devices receive it on their next sync

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials lists or creates fields
- **THEN** the response is 401 `unauthorized`

#### Scenario: Value for a field of another project
- **WHEN** a PATCH on a task carries `{"fields":{"<id>":120}}` where `<id>` belongs to a different project than the task
- **THEN** the response is 400 `invalid_input` naming the field and nothing changes

#### Scenario: Read a task
- **WHEN** a script GETs a task holding Cost 120
- **THEN** the body carries `"fields":{"<cost-id>":120}` and no `fields.<id>` keys

### Requirement: Export includes fields
The JSON export SHALL include every field definition of the user, including soft-deleted ones, under a `fields` key, and every task SHALL carry its `fields` object, including values whose definition is deleted or belongs to another project than the task.

#### Scenario: Export after defining fields
- **WHEN** the user downloads the export after adding two fields and deleting one
- **THEN** the document lists both definitions, one with `deleted_at` set, and tasks carry their values, and keeps `"format":"opentodo-export"` and `"version":1`

### Requirement: Occurrence records carry values
Completing or detaching an occurrence of a recurring task SHALL copy the series' values into the occurrence record or the detached copy, on the device and on the server alike, so the records converge to the same content.

#### Scenario: Complete a recurring task with a cost
- **WHEN** a weekly task with Cost 40 is completed on one device and the same occurrence is completed through the API
- **THEN** the single occurrence record holds Cost 40 on every device

### Requirement: Sub-projects inherit their ancestors' fields
The fields that apply to a project SHALL be the live definitions of its ancestors, farthest first, then its own, each group in position order. The ancestors are found by following parent references through live projects the person can see, stopping at a missing or deleted parent or a project already visited. The set is derived on every device, offline too, identically on device and server; nothing is written, so it converges with the project tree.

#### Scenario: A field on the parent
- **WHEN** "Scoring" defines the number field "WSJF" and has the sub-project "Topic A", which has the sub-project "Detail"
- **THEN** tasks in "Topic A" and in "Detail" show "WSJF" in the panel, as a column and as a badge, and `wsjf >= 5` matches them

#### Scenario: Value stored under the parent's field
- **WHEN** the user sets WSJF to 8 on a task in "Detail"
- **THEN** the task holds the value under the parent's field id, it reaches the user's other devices like any value, and the export shows it under that id

#### Scenario: Move a sub-project
- **WHEN** "Topic A", whose tasks hold WSJF values, is moved to the top level, offline, and later moved back under "Scoring"
- **THEN** WSJF disappears from its tasks while it is at the top level, nothing is written to the tasks, and the values show again once it is back

#### Scenario: Cycle from concurrent moves
- **WHEN** two devices move "A" under "B" and "B" under "A" offline, and both sync
- **THEN** every device and the server compute the same fields for each project, and no project is listed twice

### Requirement: Names and limits across a project tree
Names SHALL be unique, ignoring case, among the fields that apply to a project: adding or renaming a field SHALL be refused when an inherited field has the name, or when a sub-project at any depth defines one with it, naming that sub-project. The 30-field limit SHALL count own and inherited fields, and adding to a project SHALL be refused when a sub-project would pass it. A clash from a move or concurrent edits SHALL be shown, never repaired.

#### Scenario: Name used by the parent
- **WHEN** the user adds "wsjf" to "Topic A", which inherits "WSJF" from "Scoring"
- **THEN** the dialog refuses it, says the field comes from "Scoring", and keeps focus on the name

#### Scenario: Name used by a sub-project
- **WHEN** the user adds "Size" to "Scoring" while its sub-project "Topic B" defines "Size"
- **THEN** the addition is refused with a message naming "Topic B"

#### Scenario: Limit across the tree
- **WHEN** "Topic A" defines 6 fields and inherits 24, and the user adds a field to "Scoring"
- **THEN** the addition is refused with a message naming the limit and "Topic A"

#### Scenario: Clash after a move
- **WHEN** a project with its own "Size" field is moved under a project that also defines "Size"
- **THEN** both fields apply and are shown, the Fields dialog marks the clash and offers to rename the own one, and no value is changed

### Requirement: Inherited fields in the Fields dialog
A project's Fields… dialog SHALL list the inherited fields first, grouped under "From" and the defining project's name, read-only, followed by its own fields. Renaming a choice option SHALL rewrite matching values in the defining project and every sub-project at any depth, as ordinary operations; the delete confirmation SHALL count the tasks holding a value in all of them.

#### Scenario: Open the dialog of a sub-project
- **WHEN** the user opens Fields… on "Topic A"
- **THEN** the five scoring fields are listed first under "From Scoring" without edit, reorder or delete actions, and Topic A's own fields follow with their actions

#### Scenario: Rename an option used in sub-projects
- **WHEN** the choice field "Stage" of "Scoring" renames the option "Ordered" to "On order", and tasks in "Topic A" hold "Ordered"
- **THEN** those tasks are updated to "On order" as ordinary field operations, offline too, and converge like any edit

#### Scenario: Delete a field used in sub-projects
- **WHEN** the user deletes "WSJF" from "Scoring" while 12 tasks across its sub-projects hold a value
- **THEN** the confirmation states that 12 tasks hold a value, and after it the values stay in the data, hidden

### Requirement: Inherited fields and sharing
Inheritance SHALL follow only projects the person can see. A member of a shared sub-project who cannot see its parent SHALL see and edit the sub-project's own fields only, and values held under the parent's fields SHALL stay in the tasks' data, hidden for them. The dialog of a shared sub-project with inherited fields SHALL say that members see them only if they can see the defining project.

#### Scenario: Member without access to the parent
- **WHEN** the owner shares "Topic A" with a member, keeps "Scoring" private, and a task in "Topic A" holds WSJF 8
- **THEN** the member sees Topic A's own fields only, the owner still sees WSJF 8, and the member's edits leave the value in place

#### Scenario: Shared parent
- **WHEN** "Scoring" is shared with a member and the member creates a sub-project under it
- **THEN** the member's sub-project shows the scoring fields to the member

### Requirement: Inherited fields in the API and tools
The REST API SHALL accept on a task values for every field that applies to its project after the write, and SHALL refuse a create or rename of a field that breaks the name or limit rules of the project tree with 400 `invalid_input` naming the conflicting project. The assistant and MCP tools SHALL list a project's inherited fields with the id of the project that defines each.

#### Scenario: Value for an inherited field via the API
- **WHEN** a script PATCHes a task in "Detail" with `{"fields":{"<wsjf-id>":8}}`, where WSJF is defined on "Scoring"
- **THEN** the response is 200 and the task carries `"fields":{"<wsjf-id>":8}`

#### Scenario: Clash refused via the API
- **WHEN** a script POSTs a field named "Size" to "Scoring" while "Topic B" defines "Size"
- **THEN** the response is 400 `invalid_input` naming "Topic B" and nothing is written

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials patches a task's fields or creates a field
- **THEN** the response is 401 `unauthorized`

#### Scenario: Value for a field of an unrelated project
- **WHEN** a PATCH on a task in "Detail" carries a value for a field of "Garden", which is not an ancestor
- **THEN** the response is 400 `invalid_input` naming the field and nothing changes

### Requirement: Sortable custom field values
Project, label and saved-view task lists SHALL be able to order by a live Number or Date custom field. The stored sort SHALL identify its selected definition as `field:<definition-id>`. The device SHALL resolve the selected definition's decrypted name locally, then match it case-insensitively among the live definitions applicable to each task's project, including inherited definitions. The name SHALL NOT be included in synced sort values. If several definitions on one task's applicable field chain have the same name, the first in the existing applicable-field order SHALL supply that task's value. Number values SHALL be compared numerically and Date values SHALL be compared chronologically. If same-named definitions have different types across tasks, Number values SHALL sort before Date values, followed by Text values in both directions; descending SHALL reverse only values within each type. Text values SHALL compare using the same locale-aware comparison as Title with sensitivity 'base', with equal text using the existing default tie fallback. A task without an applicable definition or without a value SHALL sort after tasks with a value in either direction. A value that does not match the definition's sortable type SHALL be treated as missing for ordering. Renaming a selected definition SHALL retain its sort because the ID is stable. A deleted or unavailable selected definition SHALL fall back to the page's default order and retain the stored ID. The sort SHALL be derived on the device from synced definitions and task values, work offline and converge to the same order as those operations sync.

#### Scenario: Sort number values numerically across projects
- **WHEN** a saved view contains tasks in two projects that both define a Number field named "WSJF", with values 2 and 10
- **THEN** ordering by WSJF puts 2 before 10 ascending and 10 before 2 descending

#### Scenario: Match field names without regard to case
- **WHEN** one project defines the Number field "WSJF" and another defines the Number field "wsjf"
- **THEN** a list containing both projects offers one WSJF sort option and orders both projects' values together

#### Scenario: Sort dates chronologically
- **WHEN** tasks have values `2026-02-01` and `2026-11-01` in same-named Date fields
- **THEN** ascending order puts February before November and descending order puts November before February

#### Scenario: Missing values stay last in either direction
- **WHEN** a list is ordered by a Number field and one task has no matching definition or value
- **THEN** the task without a value appears after tasks with values in ascending and descending order

#### Scenario: Same-named fields with different types
- **WHEN** a saved view contains a Number field named "Score" in one project and a Date field named "score" in another
- **THEN** Order by offers Score once, Number values sort before Date values, followed by Text values in both directions; descending reverses only values within each type, and each task uses the first matching definition in its applicable-field order

#### Scenario: Resolve an inherited name clash
- **WHEN** a task's project has two applicable live definitions named "Size" after a project move
- **THEN** its value under the first definition in applicable-field order determines its position

#### Scenario: Same name with Number and Text definitions
- **WHEN** one project defines Number Score with value 10, another defines Text score with value "Alpha", and another task has no value
- **THEN** both directions put the number before the text before the missing value, reversing only the order within each type

#### Scenario: Parent field applies to sub-project tasks
- **WHEN** a parent project defines Number WSJF and its sub-project tasks have values in that inherited field
- **THEN** sorting by the inherited field's definition ID resolves its local name through fieldTree and orders the values numerically

### Requirement: Workspace fields
A field definition without a project SHALL be a workspace field: its `workspace_id` names the workspace, null meaning the default workspace, and it SHALL apply to every project of that workspace that is the person's own, before the project's inherited and own fields, in position order. A project someone else shared with the person SHALL get none of the person's workspace fields, and SHALL count neither for their names nor for their limit, even where the person's sidebar places it in that workspace. A project's workspace SHALL be the one the sidebar places it in (its top-level project's). A workspace field naming a workspace the person does not have (a deleted one), or one the person no longer owns (after a transfer, or one an import or another device named), SHALL apply nowhere. Only the workspace's owner SHALL define and change its fields. A workspace field SHALL live in its owner's personal data: it is written as operations, applied locally first so it works offline, converges under per-field last-writer-wins, and reaches the owner's devices only; other members of a shared workspace or project SHALL NOT receive it, and values they hold under it SHALL stay in the tasks' data, hidden for them. Values SHALL be held under the workspace field's id, like any value. The set of applicable fields SHALL be derived on every device, offline too, identically on device and server; nothing is written when a project moves between workspaces.

#### Scenario: A field for every project
- **WHEN** the owner adds the text field "Client" to the workspace Personal, offline, which holds "Kitchen" and "Garden"
- **THEN** tasks in both projects show Client in the panel, as a column and as a badge at once, `client = "Acme"` matches them, and the field reaches the owner's other devices after the network returns

#### Scenario: Another workspace
- **WHEN** Personal defines "Client" and the project "Office" is in the workspace Work
- **THEN** Office's tasks do not show Client

#### Scenario: A member of the workspace
- **WHEN** the owner of Family defines "Stage" for Family and shares the project "House" in it with Bob
- **THEN** Bob does not see Stage on House's tasks, and the owner's Stage values stay in place when Bob edits them

#### Scenario: Concurrent edits converge
- **WHEN** two of the owner's devices rename the workspace field offline and both sync
- **THEN** every device shows the name written with the greater timestamp

#### Scenario: A project someone else shared
- **WHEN** Alice shares her project "Garden", which defines "Client", with Bob, Bob's sidebar shows it in his default workspace, and Bob adds a workspace field "Client" to that workspace
- **THEN** the field is added, Garden's tasks do not show Bob's Client, and the REST API refuses a value for it on a Garden task

#### Scenario: After a transfer
- **WHEN** Alice transfers the workspace Work, which has her workspace field "Effort", to Bob
- **THEN** Effort no longer applies to Work's projects for Alice, and renaming it is refused with 400 `invalid_input` saying only the workspace's owner changes its fields

### Requirement: Names and limits across a workspace
A workspace field's name SHALL be unique, ignoring case, among the workspace's live fields and the own fields of every project in the workspace: adding or renaming one SHALL be refused naming the project that uses the name. A project field SHALL NOT take a name of a workspace field that applies to it; the refusal SHALL name the workspace. A workspace SHALL have at most 30 live fields, and adding a workspace field SHALL be refused, naming the project, when a project of the workspace already has 30 applicable fields. A clash that arrives through a move or concurrent offline edits SHALL be shown, never repaired.

#### Scenario: Name used by a project
- **WHEN** the owner adds "size" to Personal while its project "Kitchen" defines "Size"
- **THEN** the addition is refused with a message naming "Kitchen", and focus stays on the name

#### Scenario: Name used by the workspace
- **WHEN** the user adds "client" to the project "Kitchen" while Personal defines "Client"
- **THEN** the dialog refuses it and says the field comes from "Personal"

#### Scenario: Limit across the workspace
- **WHEN** "Kitchen" has 29 own fields and Personal one, and the owner adds another field to Personal
- **THEN** the addition is refused with a message naming the limit and "Kitchen"

### Requirement: Workspace fields in the Fields dialog
The owner SHALL open a workspace's Fields… dialog from the workspace's settings; it SHALL list the workspace's own fields and offer add, rename, edit options, reorder and delete with the same rules and keyboard access as a project's, with one line saying only the owner sees them when the workspace has other members. A project's Fields… dialog SHALL list its workspace's fields first, grouped under "From" and the workspace's name, read-only, with one line saying they are edited in the workspace's settings. Renaming a choice option of a workspace field SHALL rewrite matching values in every project of the workspace, as ordinary operations; the delete confirmation SHALL count the tasks holding a value in all of them.

#### Scenario: Open a project's dialog
- **WHEN** the owner opens Fields… on "Kitchen" in Personal, which defines "Client"
- **THEN** Client is listed first under "From Personal" without edit, reorder or delete actions, and Kitchen's own fields follow with their actions

#### Scenario: Rename an option across the workspace
- **WHEN** the choice field "Stage" of Personal renames "Ordered" to "On order", and tasks in "Kitchen" and "Garden" hold "Ordered"
- **THEN** those tasks are updated to "On order" as ordinary field operations, offline too

### Requirement: Workspace fields in the API and tools
`POST /api/v1/fields` SHALL accept a `workspace_id` instead of a `project_id`: a workspace the caller owns, with authentication required like every fields route. Giving both or neither, an unknown workspace, a workspace the caller does not own, or a name or limit that breaks the workspace's rules SHALL be refused with 400 `invalid_input` naming the reason, the conflicting project or the workspace; `workspace_id` SHALL be immutable. The REST API SHALL accept on a task values for the workspace fields that apply to its project. The assistant and MCP tools SHALL list a project's workspace fields first, each with the id of its workspace, and accept values for them. The export SHALL carry `workspace_id` on definitions, and importing an own export SHALL restore a workspace field and its values.

#### Scenario: Create a workspace field via the API
- **WHEN** a script POSTs `{"name":"Client","type":"text","workspace_id":"<personal>"}` with the owner's bearer token
- **THEN** the response is 201 with the field, its `workspace_id` and no project, and a task of every project in Personal accepts `{"fields":{"<client-id>":"Acme"}}`

#### Scenario: Not the owner
- **WHEN** an admin of Family who is not its owner POSTs a field with Family's `workspace_id`
- **THEN** the response is 400 `invalid_input` saying only the workspace's owner defines its fields, and nothing is written

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials creates a workspace field
- **THEN** the response is 401 `unauthorized`

#### Scenario: Value for another workspace's field
- **WHEN** a PATCH on a task in "Office", in Work, carries a value for Personal's "Client"
- **THEN** the response is 400 `invalid_input` naming the field and nothing changes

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

### Requirement: Default values for new tasks
A field definition SHALL have the additive content field `default_value`: the JSON of a value of its type, or empty for none, converging by last-writer-wins and set offline in the Fields dialog (each field's **Default** button opens an editor of its type, labelled "Default for new tasks", and the button then reads "Default: <value>"). A task created on a device in a project SHALL start with the default of every live field that applies to that project (its own, inherited, workspace and global fields), written in the task's creation operation as any value. Existing tasks, tasks moved into the project and tasks without a project SHALL NOT be changed. A default that no longer fits its field (a choice no longer among the options, a value of another type) SHALL be no default; renaming the option that is the default SHALL keep it the default; an unticked checkbox SHALL be no default. Tasks created through the REST API or the assistant tools SHALL start empty, as the server cannot read an encrypted default; they set values explicitly.

#### Scenario: A new task starts with the default
- **WHEN** "Status" in "Kitchen" has the default "Quote" and the user adds the task "Paint" to Kitchen, offline
- **THEN** Paint's Status reads "Quote", tasks created before keep an empty Status, and Paint reaches the other devices with that value after sync

#### Scenario: Renamed default option
- **WHEN** the default "Quote" is renamed to "Estimate" in the options
- **THEN** the field's default reads "Estimate" and the next new task starts with "Estimate"

### Requirement: Multiple choice fields
A field definition MAY have the type `choices` besides the types listed in "Field definition entity". It SHALL have options like a choice field, with the same limits, editor and rename behaviour. Its value SHALL be a string of one or more of its options, one per line, each at most once, written in the options' order; an empty selection SHALL clear the value (null). Clients, the REST API and assistant tools SHALL refuse a line that is not an option, a repeated line or an empty value, with the same error as a choice outside its options. The server's shape check SHALL stay the one of every value (a string), so the value and its definition may arrive in any order. Values SHALL be written offline as one `fields.<id>` operation and SHALL converge by last-writer-wins on the whole value.

The task panel SHALL edit the value with a picker that toggles options and stays open, reachable with Enter or Alt+Down; rows, cards, columns and the assistant SHALL show the options joined by commas. Renaming an option SHALL rewrite it inside every value holding it, as ordinary operations, in the same scopes as a choice field's rename. A default value MAY hold several options; a default with a line no longer among the options SHALL be no default. A filter term `name = value` SHALL match a task whose value holds that option, ignoring case. A desk's form that targets the field SHALL offer its options and set the one the visitor picks. A client that does not know the type SHALL show the value read-only as text.

#### Scenario: Two people in one field
- **WHEN** the user adds the field "For" of type multiple choice with options "Anna", "Luca" and "Sara", and picks Luca then Anna on a task while offline
- **THEN** the task holds "Anna" and "Luca", its row shows "For Anna, Luca", and the value reaches the other devices after the network returns

#### Scenario: Filter by one option
- **WHEN** tasks hold "Anna", "Anna, Luca" and "Luca" and the user filters `for = anna`
- **THEN** the first two tasks match

#### Scenario: Rename an option held with others
- **WHEN** the option "Luca" is renamed "Luca B." and a task holds "Anna" and "Luca"
- **THEN** the task holds "Anna" and "Luca B."

#### Scenario: Value outside the options
- **WHEN** an API client patches the field with "Anna\nMarco" and "Marco" is not an option
- **THEN** the response is 400 `invalid_input` naming the field and nothing changes

#### Scenario: Older client
- **WHEN** a client that does not know `choices` shows a task holding "Anna" and "Luca"
- **THEN** it shows the value as text and does not change it

### Requirement: Total row under Number columns
In a project's Columns layout on a wide screen, when at least one open task drawn in the list holds a numeric value in a Number field, the table SHALL show a total row below the open rows and before the Completed group: the task column SHALL read "Total", one cell per Number column SHALL show the sum of the values of the open tasks drawn in the list (subtasks included as they are shown), in the user's locale number format with tabular figures and a muted tone, and the cells of other columns SHALL be empty. Completed tasks and their Completed group SHALL be left out. Values that do not match the Number type SHALL be skipped, and the row SHALL be hidden when no open task drawn holds a numeric value in any Number column. The total SHALL be computed on the device from local data: it SHALL write no operation, require no schema change, and work offline and in encrypted accounts. While more than one section of the project holds open rows, each section SHALL end with a Subtotal row, quieter than the Total row, summing its own open rows (its Later included) the same way; a section whose rows hold no value SHALL show none, and with only one such section no Subtotal SHALL be shown, since it would repeat the Total (GitHub issue #3498).

#### Scenario: Sum open tasks
- **WHEN** "Bills" has the Number field "Minimum payment" and its Columns layout shows open tasks with 1200 and 35.5
- **THEN** the total row reads "Total" and shows "1,235.5" under "Minimum payment", with the other columns' cells empty

#### Scenario: Completed tasks are left out
- **WHEN** an open task holds 120 and a completed task holds 50 in the same Number field
- **THEN** the total row shows 120, and opening the Completed group does not change it

#### Scenario: Subtasks as shown
- **WHEN** a task holds 100 and its visible subtask holds 40
- **THEN** the total row shows 140; folding the parent hides the subtask from the list and the total shows 100

#### Scenario: Non-numeric values and no values
- **WHEN** a task holds a stored value that does not match the Number type and another holds 40, or no open task holds a Number value
- **THEN** the non-numeric value is skipped and the total shows 40, or the total row is not shown

#### Scenario: A subtotal per section
- **WHEN** a project's Amount column holds 120 and 30 under Client A and 25 under Client B
- **THEN** a Subtotal row reads 150 at the end of Client A and 25 at the end of Client B, and the Total row still reads 175

#### Scenario: Offline and encrypted
- **WHEN** the device is offline, or the account is end-to-end encrypted, and the user opens the project in the Columns layout
- **THEN** the total row shows the same sum from the local tasks and writes no operation

### Requirement: Number totals on a phone
Where the Columns layout is not offered because the screen is narrow, a project's list with at least one Number field SHALL end with a line that names each Number field with a value and its sum, by the rules of the Total row (open tasks shown, subtasks included, completed ones left out, formatted as the cells), and hidden when no task has a value; while two or more sections hold open tasks, each section SHALL end with the same line for its own tasks, named Subtotal.

#### Scenario: Card payments on a phone
- **WHEN** a project with a Number field "Amount" holds Hotel 120 and Taxi 30 in Client A and Lunch 25 in Client B, and is open at 390 px
- **THEN** Client A ends with "Subtotal · Amount 150", Client B with "Subtotal · Amount 25", and the list with "Total · Amount 175"
