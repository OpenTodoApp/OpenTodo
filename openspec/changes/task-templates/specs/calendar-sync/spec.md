## ADDED Requirements

### Requirement: Templated tasks are not written to the calendar
A templated task (`task-templates` "A task can be a template") SHALL NOT be part of the task feed selection a connection writes. The event the server wrote for a task that becomes templated SHALL be removed in the next cycle, as for a completed task, and that removal SHALL NOT come back as a change of the task: its due date SHALL stay. When the task stops being templated and is still in the selection, its event SHALL be written again. The removal and the rewrite are the server's own calendar writes, not operations; the task's fields change only through the op log, so there is nothing new to converge.

#### Scenario: A dated task becomes part of a template
- **WHEN** "Book the cleaner", due Friday at 10:00 with an event in the target calendar, is a subtask of "House cleaning", and "House cleaning" becomes a template
- **THEN** within a cycle the event is gone from the target calendar, and the task keeps its due date

#### Scenario: Stop using as template
- **WHEN** "House cleaning" stops being a template before Friday
- **THEN** within a cycle the target calendar holds the event for "Book the cleaner" again
