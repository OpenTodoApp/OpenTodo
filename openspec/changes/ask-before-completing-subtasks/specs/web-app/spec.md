## MODIFIED Requirements

### Requirement: A link that completes a task
Opening a task's address with `complete` (`/task/<id>?complete`, with any value or none) in the signed-in app SHALL show the task's page and, once the first sync has ended, ask **Complete task** with the task's title, offering Cancel and Complete. Complete SHALL complete the task as ticking its row does (a repeating task its current occurrence, with Undo); Cancel SHALL write nothing. When ticking the task's row would ask about its open subtasks (`subtasks` "Asking before completing open subtasks"), this dialog SHALL carry that question itself: it SHALL name the number of open subtasks and offer Cancel, "Only this task" and "Complete all" in place of Complete, with the focus on "Only this task", and no second dialog SHALL open. `complete` SHALL be removed from the address as the app opens, so a reload asks nothing. A task the device does not have SHALL get "This task no longer exists." and Close alone; a task in a project the user only views SHALL get the read-only reason and Close alone; a task already done SHALL ask nothing. The link SHALL never complete a task without the answer, and a background run of a native shell SHALL neither ask nor complete from it. The completion SHALL be written locally first, work offline and sync and converge like any completion.

#### Scenario: A tag on the washing machine
- **WHEN** the user opens `/task/<id>?complete` for the open task "Empty the washing machine" and chooses Complete
- **THEN** the task is completed with an Undo, and the address is `/task/<id>`

#### Scenario: Cancel
- **WHEN** the user opens the same link and chooses Cancel
- **THEN** the task is still open and nothing is written

#### Scenario: A repeating chore
- **WHEN** the task repeats every week and the user completes it from the link
- **THEN** its current occurrence is completed and it moves to its next date

#### Scenario: Not signed in
- **WHEN** the link is opened in a browser without a session
- **THEN** the sign-in screen shows and nothing is asked or written

#### Scenario: A tag on a task with open subtasks
- **WHEN** the preference `complete_subtasks` is `ask` and the user opens `/task/<id>?complete` for "Clean the house" with three open subtasks
- **THEN** the one dialog names three open subtasks and offers Cancel, "Only this task" and "Complete all"; "Only this task" completes the task alone, with an Undo, and no other dialog opens
