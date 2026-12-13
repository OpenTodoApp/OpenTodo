## ADDED Requirements

### Requirement: Subtasks in a project's Completed group
In a project's Completed group (list layout, web and phone), a completed subtask whose parent is also in the group SHALL be listed under its parent, indented one level per depth, in the subtasks' order, and SHALL fold with the parent's fold control as in the open list, on this device. The group's top-level rows SHALL keep the most recently completed first, each by its own completion time. A completed subtask whose parent is not in the group (still open, or in another project) SHALL be a top-level row of the group that names its parent. The group's heading count SHALL count every completed task in it, nested or not. Nothing is written: the nesting is drawn from the tasks' parents, so it follows sync like the open list.

#### Scenario: A finished task with its steps
- **WHEN** "Buy tape" was completed, then its parent "Pack boxes", and the user opens the project's Completed group
- **THEN** "Pack boxes" is a row with "Buy tape" indented under it, and the heading reads "Completed 2"

#### Scenario: A subtask of an open task
- **WHEN** "Call back" is completed while its parent "Book van" is still open
- **THEN** "Call back" is a top-level row of the Completed group that names "Book van"
