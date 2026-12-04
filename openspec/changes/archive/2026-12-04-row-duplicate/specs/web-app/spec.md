## ADDED Requirements

### Requirement: Duplicate in a task row's menu
The More actions menu of one task's row SHALL offer **Duplicate**, showing the Shift+D shortcut, to whoever may edit the task, after Edit and Open details. It SHALL run the same duplication as the task page's Duplicate and Shift+D: a copy with the task's open subtasks, written offline first as one undoable change. A menu for several selected tasks, and a viewer's menu, SHALL NOT offer it.

#### Scenario: From the row
- **WHEN** the user chooses Duplicate in the More actions menu of "Call the plumber"
- **THEN** a second "Call the plumber" appears in the list, with copies of its open subtasks

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens a task row's More actions menu
- **THEN** Duplicate is not offered
