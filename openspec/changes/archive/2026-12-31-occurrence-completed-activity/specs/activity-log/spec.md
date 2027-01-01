## MODIFIED Requirements

### Requirement: Activity events derived from operations
The activity log SHALL be derived only from the operation log; no separate event is written for a data change. Each operation SHALL map to an event naming the actor, the entity, the field changed, the old and new values when known, the time and the device it came from, with consecutive operations by the same actor on the same entity within a short window folded into one event.

#### Scenario: Create folded into one event
- **WHEN** a task is created, which produces one operation per field
- **THEN** the activity shows a single "created the task" event by the actor, not one per field

#### Scenario: Meaningful field changes
- **WHEN** a task is completed, rescheduled, reassigned, moved to another project or commented on
- **THEN** each appears as a distinct event wording the change, such as "completed", "moved the due date to 2026-10-12", "assigned to Bob", "commented"

#### Scenario: Completing a repeating task's occurrence
- **WHEN** a person completes an occurrence of a repeating task or habit, which writes a new occurrence record already completed
- **THEN** the record's activity shows "completed" by that person at that time, not "created the task"; a record written without a completion (an occurrence moved alone) still reads as created
