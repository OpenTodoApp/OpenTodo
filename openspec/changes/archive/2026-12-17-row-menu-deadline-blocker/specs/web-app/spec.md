## ADDED Requirements

### Requirement: Deadline and Blocked by in a task row's menu
The actions menu of one task's row (right-click, the row's More actions and the touch hold) SHALL offer **Deadline…** and **Blocked by…**, showing the `d` and `b` shortcuts, to whoever may edit the task, wherever the menu offers Open details. Each SHALL open the task as Open details does and open that field's picker there, the same picker the task panel shows and that `d` and `b` open; the picker SHALL write as it does from the task panel, offline first, with its usual Undo and convergence. A menu for several selected tasks, and a viewer's menu, SHALL NOT offer them.

#### Scenario: A deadline from the Inbox
- **WHEN** the user right-clicks "Call the plumber" in the Inbox and chooses Deadline…
- **THEN** the task opens beside the list with its Deadline picker open, and a date chosen there is the task's deadline

#### Scenario: A blocker from the row's menu
- **WHEN** the user opens the More actions menu of "Paint the hall" and chooses Blocked by…
- **THEN** the task opens with its Blocked by picker open, listing the open tasks it can wait for

#### Scenario: Several tasks or a viewer
- **WHEN** three rows are ticked and the user right-clicks one of them, or a viewer of a shared project opens a row's menu
- **THEN** neither Deadline… nor Blocked by… is offered
