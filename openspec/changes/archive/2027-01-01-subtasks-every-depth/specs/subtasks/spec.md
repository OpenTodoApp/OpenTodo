## ADDED Requirements

### Requirement: Subtasks at every depth in a task's Subtasks
In a task's Subtasks list (the task panel, the task page, the phone task page and an expanded row), a subtask that has subtasks of its own SHALL have a fold arrow before its checkbox, folded each time the task is shown. Opening it SHALL list its subtasks under it in their manual order, indented one step per depth, with the same checkbox, title, date, labels, own progress and waiting line as the first level, and the same fold arrow for their own subtasks, at every depth. Completed subtasks at any depth SHALL follow the list's Show completed. Ticking and opening a deeper subtask SHALL use the usual task operations. The heading's count and the move handle SHALL keep to the first level. Nothing SHALL be stored: the tree is read from the tasks the device holds, offline included, and follows synced changes.

#### Scenario: A subtask with its own
- **WHEN** Renovate has the subtask Paint, and Paint has Walls and Ceiling
- **THEN** Renovate's Subtasks shows Paint with a folded arrow and "0/2", and opening the arrow shows Walls and Ceiling under Paint, indented

#### Scenario: Tick a deeper subtask
- **WHEN** the user ticks Walls under Paint in Renovate's Subtasks
- **THEN** Walls is completed and Paint's count reads "1/2"

#### Scenario: Shown again
- **WHEN** the user opens Paint's arrow, closes the panel and opens Renovate again
- **THEN** Paint is folded
