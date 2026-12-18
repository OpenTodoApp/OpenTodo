## ADDED Requirements

### Requirement: Include sub-projects in a project's list
A project's display panel SHALL offer "Include sub-projects", a switch, off by default, while the project is shown as a List and has at least one sub-project that is not archived. The choice SHALL be personal and per project, written as the `project_prefs.sub_projects` boolean through an operation that applies at once, works offline and converges per field; a missing or non-boolean value SHALL read as off. While on, the List SHALL hold the project's own open tasks and the open tasks of every sub-project at any depth that is not archived and not under an archived project, under the page's grouping, order, query filter and duration filter; a task of a sub-project SHALL show its project on its row, and a sub-project's task whose section belongs to its own project SHALL be listed under "No section". The Sub-projects group SHALL stay above the tasks without offering to open a sub-project in place. A sub-project's task SHALL keep its project, section and order: dragging it SHALL take no place among the rows, a project's own task SHALL take no place beside it, and a drop on a section header SHALL move it into the project with Undo. Quick add SHALL add to the project itself. Completed tasks, the Board, the Timeline and the Calendar SHALL be unchanged, and with the switch off the List SHALL be exactly as without it.

#### Scenario: See everything under Work
- **WHEN** "Work" has one task, its sub-project "Servers" one open and one completed task, and "Machines" under "Desktop" under "Work" one task, and the user turns on Include sub-projects in the display panel of "Work"
- **THEN** the List of "Work" shows three tasks, "Servers" and "Machines" named on their rows, and the choice reaches the user's other devices after sync

#### Scenario: Archived sub-project
- **WHEN** Include sub-projects is on for "Work" and "Desktop" is archived
- **THEN** the tasks of "Desktop" and "Machines" leave the List of "Work"

#### Scenario: Not offered
- **WHEN** the user opens the display panel of a project without sub-projects, or of "Work" on its Board
- **THEN** the panel offers no Include sub-projects, and the Board shows only the tasks of "Work"

#### Scenario: Drag keeps projects apart
- **WHEN** Include sub-projects is on and the user drags a task of "Servers" between two rows
- **THEN** no drop line shows and the task keeps its project, section and place
