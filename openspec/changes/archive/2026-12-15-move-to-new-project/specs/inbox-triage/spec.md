## ADDED Requirements

### Requirement: Move to a new project while processing
In the Process mode's Move picker on a wide screen, typing a name no project has SHALL offer "Create “<name>”"; choosing it SHALL create that project and move the current task into it as one step with Undo, and the mode SHALL move on to the next task as after any move.

#### Scenario: Create from Process
- **WHEN** the user presses `m` on a task, types "Garden" and chooses "Create “Garden”"
- **THEN** the project "Garden" exists with the task in it, Undo is offered, and the next Inbox task is shown
