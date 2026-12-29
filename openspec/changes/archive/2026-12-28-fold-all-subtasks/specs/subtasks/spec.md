## ADDED Requirements

### Requirement: Collapse and expand all subtasks of a project
A project's menu SHALL offer Collapse all subtasks and Expand all subtasks in the list layout while the project's list has a task with subtasks (GitHub issue #3707). Collapse all subtasks SHALL fold every such task, as folding each with ← would, and Expand all subtasks SHALL open them all. The fold SHALL stay on this device only, in the same per-device set as a fold by hand, written once for the whole project; it is neither synced nor an operation. A fold or an unfold of one task afterwards SHALL work as before.

#### Scenario: Fold a long picking list
- **WHEN** a project holds two tasks with subtasks and one without, and the user chooses Collapse all subtasks in its menu
- **THEN** both parents show only their title and progress, and Expand all subtasks shows their subtasks again

#### Scenario: Nothing to fold
- **WHEN** no task of the project has subtasks
- **THEN** the project's menu offers neither item
