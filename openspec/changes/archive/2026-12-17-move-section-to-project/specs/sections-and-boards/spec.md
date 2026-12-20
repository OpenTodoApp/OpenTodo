## ADDED Requirements

### Requirement: Move a section to another project
The section menu, in the list heading and on the board column, SHALL offer "Move to project…" for a section of a project, while another live, unarchived project can take it. It SHALL open a project picker that lists those projects with their parents' names. Choosing one SHALL move the section to the end of that project's sections, with every task filed under it, open or completed, and their subtasks, as one step that a single Undo reverses. A subtask filed under the section whose parent is elsewhere SHALL stay with its parent. The section keeps its name, colour, icon and flow; a section of the same name already in the target SHALL stay a separate section. Custom field values SHALL travel with the tasks, as when a task moves to another project. A section SHALL only move between projects that are not shared: who can see a task never changes, so a section of a shared project offers no move, and shared projects are not offered as targets. An Inbox section offers no move. The move works offline and converges as ordinary field operations.

#### Scenario: Move a section with its tasks
- **WHEN** the project "Home" has the section "Outside" with "Mow" (and its subtask "Sharpen the blade") and the completed "Rake", and the user chooses "Move to project…" in its menu and picks "Garden"
- **THEN** "Outside" is the last section of "Garden", with "Mow", "Sharpen the blade" and "Rake" in it, and "Home" no longer shows it

#### Scenario: Undo
- **WHEN** the user chooses Undo on the "Moved to Garden" toast
- **THEN** "Outside" and its tasks are back in "Home", where they were

#### Scenario: Shared projects
- **WHEN** the project "Team" is shared
- **THEN** the picker of a section of "Home" does not list "Team", and a section of "Team" offers no "Move to project…"
