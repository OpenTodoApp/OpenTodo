## MODIFIED Requirements

### Requirement: Checking in an overdue habit
When a habit without a target is overdue and the logical today is one of its scheduled days, its check-in, or for an amount habit the step that reaches today's amount, (the row's button, the Today strip, the habit's page and a reminder's Done) SHALL record today as done or tiny, leave the scheduled days it skipped over without a record so they read as missed, and move the habit to its next scheduled day after today, also when it was behind by one day only, with one Undo that takes back both. On a day the habit is not scheduled, the check-in SHALL complete its late occurrence as before. Past days SHALL stay editable from the thread and the month grid. The writes SHALL be ordinary field operations that work offline and converge as any edit.

#### Scenario: Overdue daily habit
- **WHEN** Read, every day, is due Monday 5 October and the user checks it in on Wednesday 14 October
- **THEN** 14 October reads done, 5 to 13 October read missed, Read is due 15 October, and one Undo makes it due 5 October again with no record for the 14th

#### Scenario: Not a scheduled day
- **WHEN** Gym, every Monday, is due Monday 12 October and the user checks it in on Wednesday 14 October
- **THEN** 12 October reads done and Gym is due 19 October

#### Scenario: One day behind
- **WHEN** Read, every day, is due Tuesday 13 October and the user checks it in on Wednesday 14 October
- **THEN** 14 October reads done, 13 October reads missed, and Read is due 15 October

#### Scenario: An amount left short
- **WHEN** Water, 5 glasses every day, has 4 glasses on 13 November and the user adds 5 glasses on 14 November
- **THEN** 14 November reads done, 13 November stays partial with no record, and Water is due 15 November

## ADDED Requirements

### Requirement: A habit's day dragged in the calendar
While Habits is on, a habit's current occurrence dropped on another day or time in Day, Week or Month SHALL move that occurrence alone, as a later occurrence dropped there does: it gets its own record at the new date and time, and the habit keeps its schedule from its next scheduled day. A habit with a completion-relative rule SHALL move as before. The writes SHALL be ordinary field operations in one batch with one Undo, work offline and converge as any edit.

#### Scenario: Today's occurrence moved to the morning
- **WHEN** Read, every day at 20:00, is due today and the user drags it to 07:00 today in Week
- **THEN** today's Read is at 07:00, Read is due tomorrow at 20:00 and every later day keeps 20:00
