## ADDED Requirements

### Requirement: Copy subtasks to a project
The task menu of one or more tasks SHALL offer **Copy subtasks to project** when at least one of them has an open subtask. Picking a project (or no project, the Inbox), or typing a name and choosing Create for a new project, SHALL copy the open direct subtasks of the chosen tasks, in the tasks' order and then each one's own order, as new top-level tasks of that project, one per title, ignoring letter case and surrounding spaces, and leaving out titles the destination already has as open top-level tasks. A copy SHALL keep the title, notes, priority, labels and estimate, and SHALL carry no dates, repeat, assignee or subtasks. The chosen tasks and their subtasks SHALL NOT change. The copies, and the new project when one is created, SHALL be written as one undoable batch of ordinary ops, so it works offline and converges like any created task; one Undo removes them.

#### Scenario: A shopping list from recipes
- **WHEN** the user selects Lasagna (Ground beef, Tomato sauce, Cheese) and Roast pork (Pork roast, Cheese, and a completed Potatoes), chooses Copy subtasks to project and creates "Shopping"
- **THEN** the new project Shopping has Ground beef, Tomato sauce, Cheese and Pork roast, and both recipes keep their subtasks

#### Scenario: Filling an existing list
- **WHEN** the subtasks of Lasagna are copied to Groceries, which already has an open task "cheese"
- **THEN** only Ground beef and Tomato sauce are added

#### Scenario: Nothing to copy
- **WHEN** the chosen tasks have no open subtasks
- **THEN** the menu does not offer Copy subtasks to project

#### Scenario: Undo
- **WHEN** the user chooses Undo on the toast after copying into a new project
- **THEN** the copies and the new project are gone on every device
