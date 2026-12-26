## ADDED Requirements

### Requirement: Several assignees
A task SHALL have an optional `co_assignees`, a list of at most 19 distinct account ids, empty by default, written and synced as one whole-list operation that is applied locally first, works offline and converges by last-writer-wins. The server SHALL refuse at receipt, with reason `not_a_member`, a list that names a non-member, leaving the previous value on every device. A client that knows only the assignee SHALL NOT remove co-assignees.

#### Scenario: Concurrent edits
- **WHEN** Ada sets the people Ben and Cleo offline while Dan, offline, sets the assignee to Dan, and both sync
- **THEN** every device shows the same people: Dan as assignee and the co-assignees written with the greater timestamp

#### Scenario: Old client
- **WHEN** a client that knows only the assignee changes it on a task with two co-assignees
- **THEN** the co-assignees are unchanged on every device

#### Scenario: Non-member
- **WHEN** a device submits co-assignees naming an account that is not a member of the project
- **THEN** the operation is rejected with reason `not_a_member` and the task keeps its previous people everywhere

#### Scenario: A co-assignee leaves
- **WHEN** Cleo, co-assignee of "Paint the hallway" with Ben, leaves the project
- **THEN** a server-authored change removes her from the task's people and Ben stays assigned

### Requirement: Any of the people counts
The task's people SHALL be its assignee and its co-assignees, each counted once. Wherever this capability asks whether a task is assigned to a person (personal views and what derives from them, Assigned to me, Waiting, `assigned:` terms, assignment notifications), any of the task's people SHALL count, derived from local rows so it is right offline.

#### Scenario: Two people offline
- **WHEN** Ada, offline, assigns "Paint the hallway" to Ben and Cleo
- **THEN** it leaves her Today at once, and after sync it is listed in Ben's and Cleo's Today and Assigned to me, and each of them is notified once
