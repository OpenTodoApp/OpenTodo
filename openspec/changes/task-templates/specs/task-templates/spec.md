## ADDED Requirements

### Requirement: A task can be a template
A task SHALL carry an additive boolean field `template`, default false, that is not content. **Use as template** in the menu of a top-level task SHALL set it and **Stop using as template** SHALL clear it, each as one operation applied locally first, so it works offline and converges by last-writer-wins. A task SHALL be **templated** when it is a task without a parent that has `template` set, or a descendant of such a task. Templated is derived from synced fields and never written to subtasks. Viewers of the task's project SHALL be offered neither entry. A client that does not know the field SHALL keep it unchanged.

#### Scenario: Mark a tree offline
- **WHEN** the device is offline and the user chooses Use as template on "House cleaning", which has a subtask per room and steps under each
- **THEN** the whole tree is templated at once on this device, and on every device after sync

#### Scenario: Concurrent marking
- **WHEN** device A marks "Packing list" as a template and device B, offline, clears the mark later, and both sync
- **THEN** every device shows the value written with the greater timestamp

#### Scenario: Moved under another task
- **WHEN** a template is moved under another task
- **THEN** it and its subtasks are ordinary tasks until it is top-level again

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens a task menu there
- **THEN** neither entry is offered, and an operation from the viewer changing the field is refused as forbidden

### Requirement: Templated tasks are not work to do
A templated task SHALL be left out of every list and count that leaves out a kept subtask (`subtasks` "Kept subtasks"), and SHALL fire no reminder. It SHALL also be left out of CalDAV, calendar feeds, the Obsidian vault, public links, pickers that link one task to another, and the tasks a routine finds. Export, backup and Trash SHALL include it. The rule SHALL be applied from the data the device holds, offline included, and the web app and the server SHALL derive the same set, pinned by shared vectors.

#### Scenario: Out of lists and counts
- **WHEN** "Packing list" with twelve subtasks becomes a template
- **THEN** no list, count or search shows any of the thirteen tasks

#### Scenario: No reminder
- **WHEN** a reminder of a templated task falls due
- **THEN** no notification is shown and no push is sent

#### Scenario: Back to ordinary tasks
- **WHEN** the user chooses Stop using as template, on this device or another
- **THEN** the tasks are listed and counted again, with their fields as they were

### Requirement: Listing and editing templates
A **Task templates** page, reached from **More** and the command palette, SHALL list the current workspace's templates by title, from the device's data, offline included. A template SHALL open as a task does and be edited the same way, with its subtasks to any depth, and SHALL show no checkbox or other control that completes a task in it. Edits SHALL be ordinary operations and converge like those of any task.

#### Scenario: Add a step
- **WHEN** the user opens the template "House cleaning" and adds "Windows" under "Kitchen" while offline
- **THEN** the step is part of the template at once and on other devices after sync

#### Scenario: Nothing to tick
- **WHEN** the user looks through a template's subtasks
- **THEN** none of them can be completed

#### Scenario: No templates
- **WHEN** the workspace has no template
- **THEN** the page says how to make one

### Requirement: New task from template
**New task from template**, on the Task templates page and in the command palette, SHALL ask for a template and a project or the Inbox (the template's project first), then copy the task and every descendant that is not deleted to the end of that place as ordinary open tasks, in the same order and under new ids. A copy SHALL carry what Duplicate carries except do date, start date, deadline, repeat, assignee and completion, and `template` SHALL be false. Occurrence records SHALL NOT be copied. The copy SHALL be one batch with one Undo, applied on the device at once and queued while offline; it SHALL keep no reference to the template, and the limit of `project-templates` "Copies are operations that work offline" SHALL apply.

#### Scenario: A fresh copy
- **WHEN** the user creates a task from "House cleaning" in the project Home
- **THEN** Home has a new "House cleaning" with every room and every step, all open and undated, and the template is unchanged

#### Scenario: A step ticked by an older client
- **WHEN** a subtask of a template was completed through the API and the user creates a task from the template
- **THEN** the copy has that step, open

#### Scenario: Offline and undo
- **WHEN** the device is offline, the user creates a task from a template and chooses Undo
- **THEN** the copies are gone and nothing about them reaches the server

#### Scenario: Two devices
- **WHEN** two devices create a task from the same template while offline and both sync
- **THEN** every device shows two complete copies

#### Scenario: Viewer of the template's project
- **WHEN** a viewer of a shared project creates a task from a template in it
- **THEN** only projects the viewer may write to are offered, and the shared project is unchanged

### Requirement: Templates over the REST API
`template` SHALL be a field of a task in the REST API, readable and writable by a token that may write the task. `GET /api/v1/tasks` SHALL leave templated tasks out unless the request has `template=true`, which SHALL return only templated tasks. Reading a task by id SHALL answer templated tasks too. Writes SHALL go through the op log, so they converge like a device's.

#### Scenario: Default list
- **WHEN** a client lists tasks and one tree is a template
- **THEN** the answer holds none of that tree

#### Scenario: Templates only
- **WHEN** a client requests `GET /api/v1/tasks?template=true`
- **THEN** the answer holds the templated tasks and no other

#### Scenario: Invalid value
- **WHEN** a client requests `GET /api/v1/tasks?template=maybe`
- **THEN** the answer is 400 `invalid_input`

#### Scenario: Unauthenticated
- **WHEN** the same request carries no session or token
- **THEN** the answer is 401
