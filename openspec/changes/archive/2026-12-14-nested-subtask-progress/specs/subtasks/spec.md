## ADDED Requirements

### Requirement: A subtask's own progress in the checklist
In a task's Subtasks checklist (the task panel, the task page and a row's details), a subtask that has subtasks of its own SHALL show their progress after its title, as a row in a list does: a 12 px ring and "done/total", read out as "1 of 2 subtasks completed". A subtask without subtasks SHALL show nothing. The count SHALL be read from the device's rows, work offline and change as soon as a nested subtask is ticked on any device.

#### Scenario: A subtask with a checklist of its own
- **WHEN** Renovate has the subtask Paint, and Paint has Walls (done) and Ceiling (open)
- **THEN** Renovate's checklist shows "1/2" after Paint, and nothing after a subtask without subtasks
