## ADDED Requirements

### Requirement: A time in the scheduling sheet
The worded date field of the triage scheduling sheet SHALL read a time with the date as the Do on segment's field does ("tomorrow 3pm"), preview both, and on Enter set the task's do-on date and time together, then advance as any choice does. Without a typed time the sheet SHALL behave as before.

#### Scenario: Tomorrow at three
- **WHEN** today is 2026-10-14 and the user types "tomorrow 3pm" in the sheet's field and presses Enter
- **THEN** the task is due 2026-10-15 at 15:00, leaves the Inbox, and the next task is shown
