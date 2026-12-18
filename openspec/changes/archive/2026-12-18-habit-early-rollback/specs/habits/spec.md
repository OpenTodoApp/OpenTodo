# Habits Delta: Early check-in rollback

## ADDED Requirements

### Requirement: Rollback to the completed occurrence's date
Uncheck (and day-menu Clear) of a completed future current occurrence SHALL delete that record and move the series back to the occurrence's own date. Early completion of a future occurrence remains available until rolled back.

#### Scenario: Early check-in can be undone
- **WHEN** a weekly habit due Friday was checked in early on Wednesday (series now due the following Monday)
- **THEN** unchecking deletes Friday's record and moves the series back to Friday

#### Scenario: The current-occurrence day can be cleared from the day menu
- **WHEN** the user clears the habit's current-occurrence day, which is in the future
- **THEN** its record is removed and the series moves back to that date
