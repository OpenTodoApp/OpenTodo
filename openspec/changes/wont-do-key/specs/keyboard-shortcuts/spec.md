## ADDED Requirements

### Requirement: Won't do key
In a task list, `w` SHALL close the selected task, or the ticked tasks, as Won't do, as the Won't do action of the row menu and the bulk actions does, with the same toast and Undo; on a task page `w` SHALL do the same for the task. On a task already closed as Won't do, `w` SHALL reopen it. It SHALL do nothing on a task completed as done, on a task the person cannot edit and on a contextual row. The key SHALL be listed in the cheat sheet, shown beside Won't do in the row menu and the task menu, and it SHALL be off with the other single keys when single-key shortcuts are turned off.

#### Scenario: One task
- **WHEN** the user selects the open task "Repaint the fence" in a list and presses w
- **THEN** the task leaves the list and a toast "1 task marked Won't do" offers Undo

#### Scenario: Ticked tasks
- **WHEN** three tasks are ticked and the user presses w
- **THEN** all three are closed as Won't do in one batch with one Undo

#### Scenario: Reopen
- **WHEN** the user selects a Won't do task in Completed and presses w
- **THEN** the task is open again

#### Scenario: Single keys off
- **WHEN** single-key shortcuts are turned off and the user presses w on a selected task
- **THEN** nothing happens
