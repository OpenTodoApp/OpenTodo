## ADDED Requirements

### Requirement: A task can be a template
A task SHALL carry an additive boolean field `template`, default false, that is not content. **Use as template** in the menu of an open top-level task that is not a habit SHALL set it and **Stop using as template** SHALL clear it, each as one operation applied locally first, so it works offline and converges by last-writer-wins: of two concurrent writes the later one wins on every device. Both entries SHALL be offered to whoever may edit the task and to no viewer, while the workspace has Task templates on (see "Templates while the feature is off"), and SHALL be reachable by keyboard.

A task SHALL be **templated** when it is not deleted and either has no parent and has `template` set, or has a templated ancestor. The rule walks up `parent_id`; a missing or deleted ancestor, or a cycle, ends the walk as not templated, as the kept rule does (`subtasks` "Kept subtasks"). `template` on a task that has a parent counts for nothing until that task is top-level again. Completion does not change whether a task is templated. Templated is derived from synced fields and never written to subtasks: a task moved into a template is templated, a task moved out of one is ordinary again, each with no further write, and every device that holds the same rows derives the same set, offline included. The web app and the server SHALL apply the same rule, pinned by shared vectors. A client that does not know the field SHALL keep it unchanged.

#### Scenario: Mark a tree offline
- **WHEN** the device is offline and the user chooses Use as template on "House cleaning", which has a subtask per room and steps under each
- **THEN** the whole tree is templated at once on this device, and on every device after sync

#### Scenario: Concurrent marking
- **WHEN** device A marks "Packing list" as a template and device B, offline, clears the mark later, and both sync
- **THEN** every device shows the later write: "Packing list" is not a template

#### Scenario: Moved under another task
- **WHEN** a template is moved under another task
- **THEN** it and its subtasks are ordinary tasks until it is top-level again

#### Scenario: A step moved out
- **WHEN** the step "Windows" is moved out of the template "House cleaning" to the top level of the project Home, on a device that is offline
- **THEN** "Windows" is an ordinary open task in Home at once, with only the move written, and on every device after sync

#### Scenario: A task moved in
- **WHEN** an ordinary task "Descale the kettle" with a reminder is made a subtask of a step of "House cleaning"
- **THEN** it leaves the lists and its reminder does not fire while it is there

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens a task menu there
- **THEN** neither entry is offered, and an operation from the viewer changing the field is refused as forbidden

#### Scenario: Vectors agree
- **WHEN** the shared vectors (a flagged top-level task, a descendant three levels down, a flagged subtask, a deleted task in a template, a deleted ancestor, a missing ancestor, a cycle, a completed step) run in Go and in TypeScript
- **THEN** both give the same templated ids

### Requirement: Templated tasks are not work to do
A templated task SHALL be left out of every list and count that leaves out a kept subtask (`subtasks` "Kept subtasks"), and also of Completed, statistics, the weekly review, the digest and every other list or count of completed work, whatever its `completed_at`. It SHALL NOT be offered by a picker that links one task to another (blockers, a parent, a habit, a task link in a note), SHALL NOT block another task (`task-dependencies` "Blocked state is derived") and SHALL be found by no routine (`routines` "Which tasks a routine finds"); a routine step that names one (Get a specific task, Change tasks, a parent for Create tasks) SHALL fail with `not_found`, as for a task in the Trash. Starting a timer or a Focus session on a templated task SHALL NOT be offered; an entry or a session already running keeps its Stop.

A templated task SHALL fire no reminder, in the browser, on a phone or by push, while it is templated; a reminder that fell due meanwhile SHALL fire once the task is no longer templated, as for a kept subtask. It SHALL also be left out of CalDAV, the task feed, calendar sync, the vault and public links, and its published page SHALL be unavailable, as `caldav-sync`, `calendar-feeds`, `calendar-sync`, `markdown-vault`, `public-links` and `task-pages` say. Export, backup, sync between devices and Trash SHALL include it. The rule SHALL be applied from the data the device holds, offline included.

#### Scenario: Out of lists and counts
- **WHEN** "Packing list" with twelve subtasks becomes a template
- **THEN** no list, count or search shows any of the thirteen tasks

#### Scenario: A completed step
- **WHEN** a step of a template was completed through the API yesterday
- **THEN** Completed, Statistics and the weekly digest do not list or count it

#### Scenario: No reminder
- **WHEN** a reminder of a templated task falls due
- **THEN** no notification is shown and no push is sent

#### Scenario: Back to ordinary tasks
- **WHEN** the user chooses Stop using as template, on this device or another, after one reminder in the tree fell due
- **THEN** the tasks are listed and counted again with their fields as they were, completed steps are completed again, and that reminder fires once

#### Scenario: A running timer
- **WHEN** a time entry is running on a task and the task becomes part of a template
- **THEN** the running pill stays with Stop, and no new timer can be started on that task

### Requirement: Templates in shared projects
In a shared project the field is the project's data: once an owner, admin or editor makes a task a template, the tree SHALL leave the lists, counts and search of every member after their next sync, and no member's reminder for it SHALL fire, by push or on a device that knows the rule. Assignees SHALL be kept and SHALL get no notification about the change; the tasks SHALL be left out of each member's assigned lists while templated. The task's and the project's Activity SHALL show the change with its author, as an edit of the field ("changed template"); no new kind of event is added. Any member who may edit the task MAY stop using it as a template.

A member's device on an app from before this change SHALL keep showing the tree as ordinary tasks, may fire its own local reminders and may complete steps; these are ordinary operations, and a copy ignores completion. The server's lists, pushes and exits follow the rule whatever the member's app.

#### Scenario: A tree with tasks assigned to another member
- **WHEN** an editor makes "Office move" a template in a shared project while two of its subtasks are assigned to Bob and one has a reminder for him
- **THEN** after Bob's device syncs the three tasks are in none of his lists, the reminder does not fire, the subtasks are still assigned to Bob, and the task's Activity reads that the editor changed template

#### Scenario: A member on an older app
- **WHEN** Bob's phone runs an app from before this change and he completes a step of the template there
- **THEN** the step is completed on every device, the template view on a current app shows it as a step like the others, and the next copy has it open

#### Scenario: Another member stops it
- **WHEN** Bob, an editor, chooses Stop using as template while offline
- **THEN** the tree is back in his lists at once and in every member's after sync

### Requirement: Listing and editing templates
A **Task templates** page, reached from **More** (after Routines) and the command palette, SHALL list the current workspace's templates by title, from the device's data, offline included, and SHALL say on the page that these are templates. A template SHALL open as a task does and be edited the same way, with its subtasks to any depth, and SHALL show no checkbox or other control that completes or reopens a task in it. Every step that is not deleted SHALL be shown the same way whatever its `completed_at`: completion is neither shown nor changed there. Edits SHALL be ordinary operations and converge like those of any task. The page, its list and every action on it SHALL be reachable by keyboard and named for screen readers, and its text SHALL be in every shipped language.

#### Scenario: Add a step
- **WHEN** the user opens the template "House cleaning" and adds "Windows" under "Kitchen" while offline
- **THEN** the step is part of the template at once and on other devices after sync

#### Scenario: Nothing to tick
- **WHEN** the user looks through a template's subtasks, one of which was completed before the tree became a template
- **THEN** none of them can be completed or reopened, and the completed one looks like the others

#### Scenario: No templates
- **WHEN** the workspace has no template
- **THEN** the page says how to make one

#### Scenario: Keyboard only
- **WHEN** a user opens the page from the command palette, moves to a template with the arrow keys and presses Enter
- **THEN** the template opens, with focus on its title

### Requirement: New task from template
**New task from template**, on the Task templates page and in the command palette, SHALL ask for a template and a project or the Inbox, with the template's project preselected and only places the user may write to, then copy the task and every descendant that is not deleted to the end of that place, outside its sections, as ordinary open tasks, in the same order and under new ids. A copy SHALL carry the title, description, notes, priority, labels (matched by name, as `project-templates` "What a copy carries" says), estimate, the evening mark and the dependencies between tasks of the tree, and nothing else: no do date, start date, deadline, repeat, assignee, completion, reminder, comment or attachment, and `template` SHALL be false. Occurrence records SHALL NOT be copied. The copy SHALL be one batch with one Undo, applied on the device at once and queued while offline; it SHALL keep no reference to the template, and the limit of `project-templates` "Copies are operations that work offline" SHALL apply.

#### Scenario: A fresh copy
- **WHEN** the user creates a task from "House cleaning" in the project Home
- **THEN** Home has a new "House cleaning" at its end with every room and every step, all open and undated, and the template is unchanged

#### Scenario: A step ticked by an older client
- **WHEN** a subtask of a template was completed through the API and the user creates a task from the template
- **THEN** the copy has that step, open

#### Scenario: Offline and undo
- **WHEN** the device is offline, the user creates a task from a template and chooses Undo
- **THEN** the copies are gone on this device at once and, after sync, on every other device, and the template is unchanged

#### Scenario: Two devices
- **WHEN** two devices create a task from the same template while offline and both sync
- **THEN** every device shows two complete copies

#### Scenario: Viewer of the template's project
- **WHEN** a viewer of a shared project creates a task from a template in it
- **THEN** only projects the viewer may write to are offered, and the shared project is unchanged

#### Scenario: Too large
- **WHEN** a template holds 1,200 tasks
- **THEN** New task from template refuses before writing anything and names the limit

### Requirement: Templates while the feature is off
While the current workspace has `task-templates` off (`workspaces` "Workspace features"), the app SHALL offer neither Use as template nor New task from template, and templated tasks SHALL stay templated: the rule does not read the switch, so lists, reminders and the server's exits are the same on and off. The Task templates page, opened by its link or from the Task templates row of Settings → Features, SHALL show the line that the feature is off and, under it, the workspace's templates by title, each with **Stop using as template** for whoever may edit the task; it SHALL offer no editing and no copy. Stop using as template there is the ordinary operation, works offline and converges as on any device.

#### Scenario: Stop a template while the feature is off
- **WHEN** an admin turned Task templates off in a workspace with the template "Packing list", and an editor opens the Task templates page from Settings → Features while offline
- **THEN** the page reads "Task templates is off in this workspace.", lists "Packing list" with Stop using as template, and choosing it puts the thirteen tasks back in the lists at once and on other devices after sync

#### Scenario: A viewer
- **WHEN** a viewer of the template's project opens that page
- **THEN** the template is listed without Stop using as template

### Requirement: Templates over the REST API
`template` SHALL be a field of a task in the REST API: the stored flag, so a subtask of a template reads `false`. It SHALL be readable by every token that may read the task and writable with `POST /api/v1/tasks` and `PATCH /api/v1/tasks/{id}` by a session or token that may write the task; a `read` token SHALL be refused as for any other write. `GET /api/v1/tasks`, with or without `completed_after` and `completed_before`, and `GET /api/v1/views/{id}/tasks` SHALL leave templated tasks out. `GET /api/v1/tasks?template=true` SHALL return only templated tasks, subtasks of templates included, and `template=false` SHALL be the default. Reading a task by id SHALL answer templated tasks too. Writes SHALL go through the op log, so they converge like a device's; the API SHALL NOT refuse completing or changing a templated task. The workspace switch SHALL NOT change any of this.

#### Scenario: Default list
- **WHEN** a client lists tasks and one tree is a template
- **THEN** the answer holds none of that tree

#### Scenario: Templates only
- **WHEN** a client requests `GET /api/v1/tasks?template=true`
- **THEN** the answer holds the templated tasks and no other, and only the top task of each tree carries `template: true`

#### Scenario: Make a template through the API
- **WHEN** a `full` token sends `PATCH /api/v1/tasks/{id}` with `{"template": true}` for a top-level task, and a device was offline
- **THEN** the response is 200 with `template: true`, and the tree leaves that device's lists after its next sync

#### Scenario: Read token
- **WHEN** a `read` token sends the same `PATCH`
- **THEN** the response is 403 `insufficient_scope` and nothing changes

#### Scenario: Invalid value
- **WHEN** a client requests `GET /api/v1/tasks?template=maybe`
- **THEN** the answer is 400 `invalid_input`

#### Scenario: Unauthenticated
- **WHEN** the same request carries no session or token
- **THEN** the answer is 401

### Requirement: Templates in the agent tools and the CLI
The agent tools (MCP and the REST agent routes) and `ot` SHALL leave templated tasks out of their lists, search, Today summary and counts. `get_task` SHALL answer a templated task with its `template` field and its subtasks, and the write tools SHALL NOT refuse one: such a write is an ordinary operation. No tool or command makes or uses a template in this change.

#### Scenario: An assistant lists tasks
- **WHEN** an assistant calls `list_tasks` and `search_tasks` for a project that holds a template
- **THEN** neither answer holds a task of the template, and `get_task` with the template's id returns it with `template: true`

#### Scenario: ot lists
- **WHEN** the user runs `ot list` for that project
- **THEN** the template and its subtasks are not printed
