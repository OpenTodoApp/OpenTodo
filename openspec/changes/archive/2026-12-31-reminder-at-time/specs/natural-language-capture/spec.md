## ADDED Requirements

### Requirement: A reminder time on a date-only due reads as that time

When the quick add line gives a reminder time and the task's due has a date and no time, the reminder chip SHALL read that time ("Remind at 14:00"), with its day when the day is not the due day, and never an offset from the 09:00 anchor. The task page SHALL name such a reminder by the moment it fires. The reminder SHALL still be stored as an offset from 09:00 on the due day, so it fires at the typed time on the due day and keeps that time when the due date moves. A chip's tooltip SHALL open under the chip, never over the line being typed.

#### Scenario: A time on a dated task

- **WHEN** the person types "Call the tax office on 2 Jan 2027 remind me at 14:00"
- **THEN** the reminder chip reads "Remind at 14:00", and the reminder fires at 14:00 on 2 January

#### Scenario: The due moves

- **WHEN** that task's due date moves to 5 January
- **THEN** the reminder fires at 14:00 on 5 January
