## ADDED Requirements

### Requirement: A reminder from quick add's tools
Every quick add with a tool row (the phone's sheet, a list's quick add line and the native sheets) SHALL offer a reminder by touch. A reminder picked there SHALL be written into the line as reminder words the parser reads back ("remind me 1 hour before"), so the reminder chip and the saved reminder come from parsing exactly as typed words do. A pick SHALL keep the reminders already on the line, and SHALL offer a reminder relative to the due only while the line has a due.

#### Scenario: Pick a reminder
- **WHEN** the line reads `Call the plumber tomorrow 17:00` and the user picks one hour before
- **THEN** the line reads `Call the plumber tomorrow 17:00 remind me 1 hour before`, a reminder chip reads `1 hour before`, the field keeps focus, and sending adds the task with a reminder at 16:00 tomorrow

#### Scenario: No offset without a due
- **WHEN** the line reads `Call the plumber` and the user opens the reminder choices
- **THEN** no choice relative to the due is offered
