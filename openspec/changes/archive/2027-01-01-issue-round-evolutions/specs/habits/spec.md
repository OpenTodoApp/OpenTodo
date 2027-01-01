## ADDED Requirements

### Requirement: A habit reminded several times a day moves on the calendar
A habit with a daily amount and later reminder times on the same day SHALL be drawn on the calendar grid at its due time until a step is logged that day, then at the next reminder time for each logged step (the amount logged over the habit's step), and at its last time beyond that, until the day's goal is met. Only the drawing SHALL move: the habit's due time, its reminders and every edit from the calendar SHALL keep reading the habit as stored.

#### Scenario: Logged once of three
- **WHEN** a habit of 30 push-ups in steps of 10, due 10:00 with reminders at 15:00 and 20:00, has 10 logged today
- **THEN** the calendar draws it at 15:00 today, and its due time stays 10:00
