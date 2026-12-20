## ADDED Requirements

### Requirement: A repeating task's completed occurrences in a project's list
In a project's list that shows completed tasks, kept in place or in its Completed group, and in a board's Completed column, a repeating task SHALL show its open occurrence and, of its completed occurrence records, only the one completed most recently; older completed occurrences SHALL be left out of the list and of its "n completed" counts. Every other completed task SHALL be shown as before. This SHALL be presentation only: nothing SHALL be written or deleted, and the Completed view, search, the task's history and a habit's streaks SHALL keep every occurrence. It SHALL work offline from the device's own data and, since it writes nothing, converges with the tasks it reads: after a sync brings an occurrence completed on another device, the list SHALL show that one if it is the latest.

#### Scenario: A daily task in place
- **WHEN** "Water the plants" repeats every day, was completed on each of the last five days, and the project shows completed tasks in place
- **THEN** the list shows the open "Water the plants" and one ticked "Water the plants", today's, and the Completed view still lists all five

#### Scenario: In the Completed group
- **WHEN** the same project shows completed tasks in its Completed group and the user ticks today's occurrence
- **THEN** the group's count stays the same, today's occurrence replaces yesterday's in the group, and a one-off task completed earlier is still listed
