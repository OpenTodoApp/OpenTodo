## MODIFIED Requirements

### Requirement: Project progress on the project page
A project's page SHALL show the project's progress at the top of its project menu as a progress ring and the words "40% done"; on a phone the line under the title SHALL read "40% done". The header's row SHALL not carry it (app-shell "Two actions in a page header"). The figure SHALL be the project's own tasks at every level of subtask, by the rule of statistics "Project health": completed tasks over completed and open tasks (deferred and someday ones included), a recurring series counted once through its open task, and deleted, skipped and start guide sample tasks left out; it SHALL equal the All projects table's progress for the project's unfolded row. A project whose flow is Area, a reusable list (reusable-lists "Reusable list mode"), which is restocked rather than finished, and a project with no counted task SHALL show no progress, on its page and in its All projects row; a reusable list's tasks still count in a folded parent's figures, as an area's do. The figure SHALL be worked out on the device from local rows, offline too, with no request, no write and nothing stored, and SHALL update live after a local write or a sync, so two synced devices show the same figure.

#### Scenario: Beside the title
- **WHEN** "Website launch" has three completed tasks and two open ones and the user opens its project menu
- **THEN** the menu starts with a ring and "60% done", the same figure as its All projects row

#### Scenario: Ticking a task offline
- **WHEN** the device is offline and the user completes one of the two open tasks
- **THEN** the figure reads "80% done" at once

#### Scenario: Recurring series and samples
- **WHEN** a project holds one open task, one completed task, a daily series completed on five days and the start guide's sample tasks
- **THEN** its page reads "33% done": the series counts once as open and the samples not at all

#### Scenario: An area or an empty project
- **WHEN** the user opens an area, or a project with no task yet
- **THEN** no progress shows in its menu or under its title

#### Scenario: A grocery list for the next trip
- **WHEN** a reusable "Groceries" list holds fifteen items ticked off on the last trip and ten added for this one
- **THEN** no progress shows on its page or in its All projects row, and turning the mode off shows "60% done"
