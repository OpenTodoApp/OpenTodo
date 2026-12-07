## ADDED Requirements

### Requirement: Reminders on missed occurrence days
A relative reminder of an open repeating task with a calendar rule (a habit included) SHALL fire again on each later occurrence day the series passes while open, at that day's due time plus its offset, until the task is completed or skipped. The firing time SHALL be derived on each device and on the server from the rule, the due and the offset, and SHALL never be written. A delivery or a dismissal at or after it SHALL answer it, so it fires once per occurrence day. Absolute and deadline reminders, rules repeating after completion and occurrence records SHALL NOT repeat. Away periods, archived or trashed projects and graduated habits SHALL hold it as they hold any reminder.

#### Scenario: Habit left unchecked
- **WHEN** a daily habit with a reminder at 09:00 is not checked in on Monday
- **THEN** its reminder fires again on Tuesday at 09:00, and on each later day until it is checked in or skipped

#### Scenario: Weekly task
- **WHEN** a weekly task due on Monday with a reminder at its due time is still open on Wednesday
- **THEN** no reminder fires on Wednesday, and one fires the next Monday

#### Scenario: Dismissed today
- **WHEN** the person dismisses Tuesday's repeat of an open daily task
- **THEN** it does not fire again on Tuesday, and fires on Wednesday

#### Scenario: Completed
- **WHEN** the task is completed on Tuesday evening
- **THEN** no repeat fires on Wednesday; the next occurrence's reminder follows the new due date as before
