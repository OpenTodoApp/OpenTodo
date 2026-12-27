## ADDED Requirements

### Requirement: A dropped subtask keeps its place beside completed ones
A subtask dropped among its parent's subtasks SHALL be placed among all of them, completed ones included, so that it lands between the two the task panel showed it between, also when they were created within the same second. The write SHALL be the moved task's position (and its neighbours' only when the gap leaves no room), applied offline and converging per field.

#### Scenario: Below a completed subtask
- **WHEN** One (completed), Two and Three were pasted as subtasks together and the person drags Three between One and Two
- **THEN** the order is One, Three, Two
