## ADDED Requirements

### Requirement: Time with subtasks
A task whose subtasks have tracked time SHALL show its time together with theirs, marked "with subtasks", in its row and in its details. A task without subtasks' time SHALL show its own time as before.

#### Scenario: A parent with tracked subtasks
- **WHEN** a task has 1 hour tracked and its subtask 30 minutes
- **THEN** the task's row shows "1h 30m with subtasks"
