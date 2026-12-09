# billable-tasks Specification

## Purpose
Billable tasks and projects, the text for the invoice on each billable task, the person's reusable billing snippets with suggestions while typing, and the fields in the REST API and the agent tools (GitHub issue 2492).

## Requirements

### Requirement: Billing switch
Settings › General › Features SHALL offer a **Billing** switch stored as the synced preference `user_prefs.billing` (`"on"`; empty or any other value reads as off and is kept), off by default. While it is off the interface SHALL show no billing control, except the project menu item of a project that is already billable; values SHALL stay, sync and keep working in filters, the REST API and the agent tools. The switch SHALL be written offline first and converge by last-writer-wins.

#### Scenario: Turned on
- **WHEN** the user turns Billing on
- **THEN** the task page shows a Billing group and the user's other devices show it after their next sync

#### Scenario: Off keeps values
- **WHEN** a task has a billing text and the user turns Billing off
- **THEN** the Billing group is hidden and the text is unchanged in the export and the REST API

### Requirement: Billing snippets
While Billing is on, Settings › General › Features SHALL show **Billing snippets** under the Billing row: a multi-line field holding the person's reusable lines, one per line, stored as the synced preference `user_prefs.billing_snippets`, written when focus leaves with blank lines and duplicates dropped, at most 100 lines of 200 characters. Snippets are user-written content: an encrypted account SHALL encrypt them. They SHALL be personal and SHALL sync to the person's own devices only.

#### Scenario: Snippets saved
- **WHEN** the user writes "Install updates" and "Misc. tests" on two lines and leaves the field
- **THEN** both are the user's snippets on every device of the account, offline included

### Requirement: Billable tasks and projects
A task SHALL carry a `billable` flag and a project a `billable` flag. A task SHALL be billable when its own flag or its project's flag is true; a project's flag SHALL NOT reach its sub-projects and SHALL NOT write anything on its tasks. While Billing is on, the task page and the docked panel SHALL show a Billing group after Fields with a **Billable** switch; in a billable project the switch SHALL show on, disabled, naming the project. The project menu SHALL offer the check item **Billable tasks** to whoever may change the project while Billing is on or the project is billable. Both flags SHALL be written as operations, offline first, converging by last-writer-wins; viewers SHALL see them read-only.

#### Scenario: Billable project
- **WHEN** an editor checks Billable tasks on the project "Client A"
- **THEN** every task of "Client A", including one added later on another device, shows the Billing text field, and no task op is written

#### Scenario: Viewer
- **WHEN** a viewer of a shared billable project opens one of its tasks
- **THEN** the Billable switch and the Billing text are shown read-only

### Requirement: Billing text
While Billing is on and a task is billable, the Billing group SHALL show a multi-line **Billing text** field stored as `task.billing_text`, user-written content (encrypted on an encrypted account), at most 5,000 characters, written when focus leaves as one undoable operation; Escape SHALL restore the stored text. A task that stops being billable SHALL keep its text. The text SHALL converge by last-writer-wins and be carried by the export and the REST task shape.

#### Scenario: Text written offline
- **WHEN** the user writes three lines in the Billing text of a task while offline and leaves the field
- **THEN** the task holds the text at once, and other devices show it after the device syncs

### Requirement: Inserting snippets
Under the Billing text, **Add snippets** SHALL open a searchable list of the person's snippets in which several can be chosen; **Add** SHALL append the chosen snippets, one line each, in the order of the snippet list, skipping a line the text already holds. While the caret is on a line of at least two characters, the field SHALL suggest up to five lines that contain the typed text, ignoring case and accents: the person's snippets first, then lines of other tasks' billing texts on the device, most used first, without duplicates. ArrowDown and ArrowUp SHALL move through the suggestions, Enter or Tab SHALL replace the current line with the highlighted one, and Escape SHALL close the list. Suggestions SHALL read local data only and work offline.

#### Scenario: Several snippets
- **WHEN** the user chooses "Install updates" and "Misc. tests" in Add snippets and presses Add
- **THEN** both lines are appended to the billing text, one per line

#### Scenario: Suggestion while typing
- **WHEN** the user types "upd" on a new line and presses Tab
- **THEN** the line reads "Install updates"

#### Scenario: A colleague's wording
- **WHEN** another member wrote "Assign fixed IP address" in a task of the shared project and the user types "fixed ip"
- **THEN** "Assign fixed IP address" is suggested

### Requirement: Billing in the API and for agents
The REST task shape SHALL carry `billable` and `billing_text`, and the project shape `billable`, accepted on create and patch with the generic kind checks (a non-boolean `billable` or a non-string `billing_text` is answered 400) and refused without authentication (401). The agent tools SHALL read both task fields and write them through their task write tools, with `billing_text` marked as untrusted text on read.

#### Scenario: Patched by a script
- **WHEN** a script PATCHes a task with `{"billable": true, "billing_text": "Install updates"}` and a bearer token
- **THEN** the task is billable with that text and devices show it after their next sync

#### Scenario: Invalid value
- **WHEN** a script PATCHes a task with `{"billable": "yes"}`
- **THEN** the answer is 400 and the task is unchanged

#### Scenario: Unauthenticated
- **WHEN** a request without a session or token PATCHes a task's billing text
- **THEN** the answer is 401
