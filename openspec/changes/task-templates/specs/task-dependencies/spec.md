## MODIFIED Requirements

### Requirement: Blocked state is derived
A task SHALL be blocked while at least one task in its `blocked_by` is known locally, not deleted, not completed and not templated (`task-templates` "A task can be a template"). Ids that name a deleted, purged, unknown, completed or templated task SHALL not block and SHALL stay in the list without any write. The state SHALL be computed from local data, so it is correct offline and identical on every device holding the same operations.

#### Scenario: Blocker completed elsewhere
- **WHEN** "Book flights" is blocked by "Confirm dates" and another device completes "Confirm dates", then this device syncs
- **THEN** "Book flights" is no longer blocked, with no operation written for it

#### Scenario: Blocker reopened
- **WHEN** "Confirm dates" is reopened
- **THEN** "Book flights" is blocked again on every device after sync

#### Scenario: Blocker not received yet
- **WHEN** a device receives a task's `blocked_by` before the blocker's own operations
- **THEN** the task is shown as not blocked until the blocker arrives, and nothing is written

#### Scenario: Recurring blocker
- **WHEN** a task is blocked by a recurring task and the current occurrence is completed
- **THEN** the task stays blocked, because the series moves on and remains open

#### Scenario: Blocker becomes a template
- **WHEN** "Pack the car" is blocked by "Packing list", and "Packing list" becomes a template on another device, then this device syncs
- **THEN** "Pack the car" is no longer blocked, with no operation written for it, and it is blocked again when "Packing list" stops being a template
