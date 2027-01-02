## MODIFIED Requirements

### Requirement: Todoist dates
A Todoist date string SHALL become the task's due date. Date strings are written in the language named by the row (for example `21 Okt.` in German) and may omit the year, which SHALL be taken from the export date. Every bundled language SHALL be read with its accented letters as written (for example `12 października` in Polish or `3 Şubat` in Turkish), folded as the quick-add vocabulary folds them on the device. Recurring strings SHALL become recurrence rules where the rule grammar can express them, keeping the rule's time of day (`at 11:30am`) as the due time, a `starting` date as its first date, Todoist's `every!` as `after completion` where the grammar allows it, and a day of the month with an interval (`every 3 months on the 15th`) as the interval from the next such day. A string that cannot be read SHALL leave the task without a due date and add a warning quoting it.

#### Scenario: Localised date without a year
- **WHEN** a backup exported on 2026-09-19 has a task dated `21 Okt.` with date language `de`
- **THEN** the task is due on 2026-10-21

#### Scenario: Accented Polish date
- **WHEN** a backup exported on 2026-09-19 has a task dated `12 października` with date language `pl`, and another dated `dziś`
- **THEN** the first task is due on 2026-10-12 and the second on 2026-09-19, with no warning

#### Scenario: Recurring date string
- **WHEN** a task's date is `every monday`
- **THEN** it is imported as a recurring task with the rule `every monday` and its next Monday as due date

#### Scenario: A rule's time and start
- **WHEN** on Thursday 2026-12-31 a task's date is `every 2 fridays at 11:30am`, and another's is `every 2 weeks starting Jan 5`
- **THEN** the first repeats every 2 weeks on Friday, due 2027-01-01 at 11:30, and the second every 2 weeks, due 2027-01-05
