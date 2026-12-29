## ADDED Requirements

### Requirement: Date and project keys in a task list
In a task list or board, `t` SHALL open the date dialog of the actions menu ("Date for N tasks") and `Shift+M` SHALL open the actions menu at Move to project, each for the ticked tasks, else for the selected task. The writes SHALL be the menu's own ops with Undo, applied offline at once and converging like any date or project change. Scopes that bind `t` (timeline, calendar views) SHALL keep it.

#### Scenario: Date for the selected task
- **WHEN** a task is selected in a list, nothing is ticked, and the user presses `t`, types `fri` and presses Enter
- **THEN** the task is due next Friday, and Undo puts the old date back

#### Scenario: Move the ticked tasks
- **WHEN** three tasks are ticked and the user presses `Shift+M`
- **THEN** the actions menu for the three tasks opens at Move to project, and picking a project moves all three

#### Scenario: The timeline keeps its key
- **WHEN** a project shows as a timeline and the user presses `t`
- **THEN** the timeline goes back to today and no date dialog opens
