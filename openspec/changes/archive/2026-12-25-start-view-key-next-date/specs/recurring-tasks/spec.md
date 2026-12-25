## ADDED Requirements

### Requirement: The next date after completing
When the person completes one repeating task (from a list, the panel, the calendar, a key or a native list screen) and its series moves on to a next occurrence, the completion toast SHALL read "“{title}” completed. Next: {when}", where {when} is the series' new due date in a row's words as of today (Tomorrow, a weekday within the week, otherwise a short date), with its time when it has one. The toast SHALL keep its Undo and any action it offers. The undo history and the feedback after Undo SHALL keep "“{title}” completed". Completing several tasks at once SHALL keep its count, and a series that ends with this completion SHALL show the plain completion toast. The date comes from the completion's own batch, so it shows offline; the completion converges as before.

#### Scenario: Weekly task
- **WHEN** today is Monday 2026-12-28 and the user completes "Bins out", repeating every Monday and due today
- **THEN** the toast reads "“Bins out” completed. Next: 4 Jan" with Undo

#### Scenario: Daily task with a time
- **WHEN** the user completes "Stretch", repeating every day at 08:00
- **THEN** the toast reads "“Stretch” completed. Next: Tomorrow 08:00"

#### Scenario: Undo keeps the plain name
- **WHEN** the user completes "Bins out" and then opens the command palette
- **THEN** it offers "Undo: “Bins out” completed"

#### Scenario: Last occurrence
- **WHEN** the user completes the last occurrence of a series that ends after 3 times
- **THEN** the toast reads "“{title}” completed" and names no next date
