## MODIFIED Requirements

### Requirement: TickTick habits

The importer SHALL read TickTick's habit export, an Excel workbook (`.xlsx`) with one sheet per habit, as the format `ticktick-habits`, with no dependency beyond the standard library and within the ZIP limits. Each habit sheet SHALL become a habit with the same name, its frequency as the schedule (or a weekly or monthly target, also when written as TickTick writes it, "every week 3 days"), an amount goal above 1 a day as an amount habit, and an archived habit graduated. A quote of `null` SHALL be no description. Each log day SHALL become the record the app writes when a day is logged: completed at the logged time, skipped when not achieved, the day's amount as a tally for an amount habit, and mood and log text as the day's note. Reminders and sections SHALL NOT be imported, and the preview SHALL say that reminders are not. Every write SHALL go through the operation log of the import job, so devices that are offline receive the habits on their next sync and converge, and undo removes the habits with their history.

#### Scenario: A habit with its history

- **WHEN** a person imports a habit export whose habit was done on the last two days, today included
- **THEN** the habit exists with a two-day streak and its next date is tomorrow

#### Scenario: Archived habit

- **WHEN** a sheet's habit status is ARCHIVED
- **THEN** the habit is imported graduated, with its done, skipped and missed days

#### Scenario: Amount habit

- **WHEN** a habit's goal is 8 Glass/day and a day logged 5 check-ins without completing
- **THEN** the habit has an amount of 8 glass and that day reads as partial with 5

#### Scenario: TickTick's weekly target

- **WHEN** a sheet's frequency is "every week 3 days" and its quote is "null"
- **THEN** the habit has a target of 3 a week, no description and no warning

#### Scenario: Another workbook

- **WHEN** a person uploads an Excel workbook with no habit sheets
- **THEN** the import is refused with `400 invalid_file` and nothing is written

#### Scenario: Importing the same file again

- **WHEN** a person imports the same habit export twice
- **THEN** the second preview skips every habit as already imported
