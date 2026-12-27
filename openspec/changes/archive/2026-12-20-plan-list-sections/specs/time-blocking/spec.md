## ADDED Requirements

### Requirement: Planning list keeps a project's shape
When the planning list's source is a project, it SHALL show the project's unplaced tasks under the project's live section headings in section order, tasks without a section first and without a heading, each heading with its count and total estimate. A subtask SHALL be indented under its parent in the project's order. Tasks of an archived section SHALL be left out, a task of a deleted section SHALL count as without a section, and a section with no task to plan SHALL not show. When the source is a saved view that groups into two or more groups, the list SHALL keep the view's groups. Lists and labels SHALL stay one flat list.

#### Scenario: Sections and subtasks
- **WHEN** the user plans from "Home renovation", which has the sections "Planning" and "Waiting" and a task "Kitchen cabinets" with the subtask "Order the hinges"
- **THEN** "Kitchen cabinets" shows first with "Order the hinges" indented under it, then "Planning" and "Waiting" with their tasks and counts

#### Scenario: Archived section
- **WHEN** the project's "Someday" section is archived
- **THEN** none of its tasks show in the planning list
