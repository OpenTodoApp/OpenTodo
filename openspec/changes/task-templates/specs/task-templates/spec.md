## ADDED Requirements

### Requirement: Task templates switch
Each user SHALL have the additive `user_prefs` field `task_templates` (`on` = on; empty or unknown = off, an unknown value is kept), editable offline, synced to that user's devices only and converging by last-writer-wins. Settings → Features SHALL show **Task templates** as a switch in Planning, off by default for every user and so in every workspace, those that existed before this change included. It is the person's own switch and applies in every workspace they use; no workspace setting and no server setting turns it on.

While it is off, the app SHALL offer no Task templates page, no **Use as template** and no **New task from template**, and SHALL delete nothing. A template SHALL stay a template: the rule of "Templated tasks are not work to do" reads the task and never the switch. **Stop using as template** SHALL stay in the menu of a task that is a template. The Task templates page, opened by its link while the switch is off, SHALL say that Task templates is off and offer to turn it on.

#### Scenario: Off by default in an existing workspace
- **WHEN** a server is upgraded and an account with two workspaces syncs
- **THEN** the switch reads off in both, nothing is stored for it, and the task menus, More and the palette are as they were before

#### Scenario: Turned on offline
- **WHEN** Ada turns Task templates on while her device is offline
- **THEN** that device offers Use as template at once, her other devices offer it after sync, and nobody else's does

#### Scenario: Turned off with a template
- **WHEN** a user with the template "Packing list" turns the switch off and later on again
- **THEN** in between, "Packing list" is in no list, its own menu still offers Stop using as template, and afterwards the Task templates page lists it as before

### Requirement: A task can be a template
A task SHALL carry an additive boolean field `template`, default false, that is not content. **Use as template** in the menu of an open top-level task that is not a habit SHALL set it and **Stop using as template** SHALL clear it, each as one operation applied locally first, so it works offline and converges by last-writer-wins: of two concurrent writes the later one wins on every device. Both entries SHALL be offered to whoever may edit the task and to no viewer, Use as template only while the user's switch is on, and SHALL be reachable by keyboard.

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
A templated task SHALL be left out of every list, count and search that leaves out a kept subtask (`subtasks` "Kept subtasks"), in the app and in the agent tools, `ot` and the weekly digest. Since a templated task can be completed and a kept one cannot, it SHALL also be left out of Completed, Statistics, the weekly review and every other list or count of completed work there, whatever its `completed_at`. It SHALL fire no reminder, in the browser, on a phone or by push, while it is templated; a reminder that fell due meanwhile SHALL fire once the task is no longer templated, as for a kept subtask. The rule SHALL be applied from the data the device holds, offline included.

Everywhere else, and in whether it blocks another task, a templated task SHALL be treated as a kept subtask is, with no rule of its own: CalDAV, the task feed, calendar sync, the vault, public links, published task pages, routines and the REST task lists read it as the task its fields describe. Export, backup, sync between devices and Trash SHALL include it.

#### Scenario: Out of lists and counts
- **WHEN** "Packing list" with twelve subtasks becomes a template
- **THEN** no list, count or search in the app shows any of the thirteen tasks

#### Scenario: A completed step
- **WHEN** a step of a template was completed through the API yesterday
- **THEN** Completed, Statistics and the weekly digest do not list or count it

#### Scenario: No reminder
- **WHEN** a reminder of a templated task falls due
- **THEN** no notification is shown and no push is sent

#### Scenario: Back to ordinary tasks
- **WHEN** the user chooses Stop using as template, on this device or another, after one reminder in the tree fell due
- **THEN** the tasks are listed and counted again with their fields as they were, completed steps are completed again, and that reminder fires once

#### Scenario: An assistant and the CLI
- **WHEN** an assistant calls `list_tasks` and `search_tasks`, and the user runs `ot list`, for a project that holds a template
- **THEN** none of the answers holds a task of the template, and `get_task` with the template's id returns it with its subtasks

#### Scenario: A calendar app
- **WHEN** "Packing list" is served over CalDAV, becomes a template, and a calendar app then completes one of its steps
- **THEN** the app still has the tasks as before, the step is completed by an ordinary operation, and the next copy of the template has it open

### Requirement: Templates in shared projects
In a shared project the field is the project's data: once an owner, admin or editor makes a task a template, the tree SHALL leave the lists, counts and search of every member after their next sync, whether or not that member has the switch on, and no member's reminder for it SHALL fire, by push or on a device that knows the rule. Assignees SHALL be kept and SHALL get no notification about the change. Activity SHALL show the change with its author, as an edit of the field ("changed template"). Any member who may edit the task MAY stop using it as a template, with the switch off too.

A member's device on an app from before this change SHALL keep showing the tree as ordinary tasks; what is done there are ordinary operations, and a copy ignores completion.

#### Scenario: A member with the switch off
- **WHEN** an editor makes "Office move" a template in a shared project while two of its subtasks are assigned to Bob, who never turned Task templates on, and one has a reminder for him
- **THEN** after Bob's device syncs the three tasks are in none of his lists, the reminder does not fire, the subtasks are still assigned to Bob, and the task's Activity reads that the editor changed template

#### Scenario: A member on an older app
- **WHEN** Bob's phone runs an app from before this change and he completes a step of the template there
- **THEN** the step is completed on every device, the template view on a current app shows it as a step like the others, and the next copy has it open

#### Scenario: Another member stops it
- **WHEN** Bob, an editor, opens the template by its link while offline and chooses Stop using as template
- **THEN** the tree is back in his lists at once and in every member's after sync

### Requirement: Listing and editing templates
A **Task templates** page, reached from **More** (`app-shell` "Task templates in More") and with **Go to Task templates** in the command palette while the switch is on, SHALL list the current workspace's templates by title, from the device's data, offline included, and SHALL say on the page that these are templates. A template SHALL open as a task does and be edited the same way, with its subtasks to any depth, and SHALL show no checkbox or other control that completes or reopens a task in it. Every step that is not deleted SHALL be shown the same way whatever its `completed_at`: completion is neither shown nor changed there. Edits SHALL be ordinary operations and converge like those of any task. The page, its list and every action on it SHALL be reachable by keyboard and named for screen readers, and its text SHALL be in every shipped language.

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
**New task from template**, on the Task templates page and in the command palette while the switch is on, SHALL ask for a template and a project or the Inbox, with the template's project preselected and only places the user may write to, then copy the task and every descendant that is not deleted to the end of that place, outside its sections, as ordinary open tasks, in the same order and under new ids. A copy SHALL carry the title, description, notes, priority, labels (matched by name, as `project-templates` "What a copy carries" says), estimate, the evening mark and the dependencies between tasks of the tree, and nothing else: no do date, start date, deadline, repeat, assignee, completion, reminder, comment or attachment, and `template` SHALL be false. Occurrence records SHALL NOT be copied. The copy SHALL be one batch with one Undo, applied on the device at once and queued while offline; it SHALL keep no reference to the template, and the limit of `project-templates` "Copies are operations that work offline" SHALL apply.

#### Scenario: A fresh copy
- **WHEN** the user creates a task from "House cleaning" in the project Home
- **THEN** Home has a new "House cleaning" at its end with every room and every step, all open and undated, and the template is unchanged

#### Scenario: A step ticked elsewhere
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

### Requirement: The template field in the REST API
`template` SHALL be a field of a task in the REST API: the stored flag, so a subtask of a template reads `false`. It SHALL be readable by every token that may read the task and writable with `POST /api/v1/tasks` and `PATCH /api/v1/tasks/{id}` by a session or token that may write the task, with the kind check of any boolean field. The task lists SHALL answer templated tasks as they answer kept subtasks; no parameter is added. Writes SHALL go through the op log, so they work for offline devices at their next sync and converge like a device's. The person's switch SHALL NOT change any of this.

#### Scenario: Make a template through the API
- **WHEN** a `full` token sends `PATCH /api/v1/tasks/{id}` with `{"template": true}` for a top-level task, and a device was offline
- **THEN** the response is 200 with `template: true`, and the tree leaves that device's lists after its next sync

#### Scenario: The list is unchanged
- **WHEN** a client requests `GET /api/v1/tasks` before and after "Packing list" becomes a template
- **THEN** both answers hold the same tasks, and in the second "Packing list" carries `template: true`

#### Scenario: Read token
- **WHEN** a `read` token sends the same `PATCH`
- **THEN** the response is 403 `insufficient_scope` and nothing changes

#### Scenario: Invalid value
- **WHEN** a client sends `PATCH /api/v1/tasks/{id}` with `{"template": "yes"}`
- **THEN** the answer is 400 and nothing changes

#### Scenario: Unauthenticated
- **WHEN** the same request carries no session or token
- **THEN** the answer is 401
