## ADDED Requirements

### Requirement: Waiting on someone outside the app
A task SHALL have an optional `waiting_on`, a name of at most 80 characters typed by the user, empty by default, and `waiting_since`, the local day it was set. Both SHALL be written as ordinary operations that apply locally first, work offline and converge by last-writer-wins. `waiting_on` SHALL be content, encrypted like the title for an account with end-to-end encryption. The name SHALL never be treated as an account and OpenTodo SHALL never contact the person.

#### Scenario: Offline and convergent
- **WHEN** Ada, offline, sets "Boiler quote" to wait on Marco while her other device, offline, sets it to wait on Bank, and both sync
- **THEN** every device shows the name written with the greater timestamp

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption sets a task to wait on Marco
- **THEN** the server stores the name encrypted, and a device without the key shows no name

### Requirement: Outside people in the assignee picker
The assignee picker SHALL list, under "Not in the app", the names already used on the user's tasks, each once whatever its case, most used first, and SHALL offer to add a typed name. A task with a rotation SHALL offer no outside names. In a project where the user is the only member, the Add menu SHALL offer "Waiting on someone".

#### Scenario: Personal task
- **WHEN** Ada picks "Waiting on someone" from the Add menu of a task in her own project and types Luca
- **THEN** the task waits on Luca

### Requirement: Waiting and assignees exclude each other
Picking an outside person SHALL set `waiting_on`, set `waiting_since` to today unless the same name was already set, and clear the assignee and co-assignees, in one step of undo history. Any write of the task's people SHALL clear `waiting_on` and `waiting_since` in the same step.

#### Scenario: Pick a name used before
- **WHEN** Ada opens Assignee on "Boiler quote", assigned to Ben, and picks Marco under "Not in the app"
- **THEN** the task waits on Marco since today, has no assignee, and Undo restores Ben

#### Scenario: Back to a member
- **WHEN** Ada picks Ben on a task waiting on Marco
- **THEN** the task is assigned to Ben and waits on nobody

### Requirement: Waiting on someone in rows and the panel
A task waiting on someone outside the app, with no assignee, SHALL show the name and how long it has waited ("Marco · 3d", "Marco · today") where rows show the assignee, on desktop, phone and native rows, read to screen readers as "Waiting on Marco for 3 days"; Show on rows' Assignee SHALL hide it, and a completed task SHALL not show it on phone rows. The task panel's Who line SHALL read "waiting on Marco · 3d".

#### Scenario: Native row
- **WHEN** a task waits on Marco since three days ago and appears in a native list
- **THEN** its row's facts include "Marco · 3d" after the deadline
