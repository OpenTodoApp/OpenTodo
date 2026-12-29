## ADDED Requirements

### Requirement: Clear takes a task out of Someday

The date sheet of a task in Someday and its Do on popover SHALL offer Clear, which SHALL bring the task back from Someday without a date, as one step with Undo. Picking Someday again in the date sheet SHALL do the same.

#### Scenario: Clear on a task in Someday

- **WHEN** someone opens the date sheet of a task in Someday and taps Clear
- **THEN** the task is no longer in Someday and has no date, and Undo puts it back in Someday
