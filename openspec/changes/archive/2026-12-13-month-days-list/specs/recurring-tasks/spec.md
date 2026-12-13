## MODIFIED Requirements

### Requirement: Rule grammar
The grammar SHALL be case-insensitive English of the form `every <pattern> [after completion] [until YYYY-MM-DD | for N times]` and SHALL be documented. Patterns SHALL include `day`, `N days`, `week`, `N weeks`, `N weeks on` one or more weekday names (`every 2 weeks on saturday`), `weekday`, `month`, `N months`, `year`, one or more weekday names, a day of month (`15th`) or several (`1st, 15th`, `10th and 25th`: each of those days every month, separated like weekday names, stored in ascending order without repeats, each clamped to the month's last day like a single day, a date two of them fall on counting once), `last day`, an ordinal weekday of the month (`1st weekday` to `4th weekday`, or `last weekday`: that Monday-to-Friday day of each month, counting only Monday to Friday), an ordinal weekday (`2nd tuesday`, `last friday`), and an ordinal weekday of a month (`last sunday of march`, `4th thursday in november`: that weekday once a year in that month, `of` or `in`, full month names or their first three letters, stored with `of` and the full name). Ordinals SHALL be written as words (`first` to `fourth`, `last`) or with a suffix (`1st` to `4th`). Parsing SHALL produce one canonical lowercase form that is what gets stored, with ordinals in suffix form (`every first weekday` is stored as `every 1st weekday`, `every week on tue` as `every tuesday`). `N weeks on` weekdays SHALL be a calendar pattern, never completion-relative. A rule is a string field, so it works offline and converges by the field's last-writer-wins like any other.

#### Scenario: Canonical storage
- **WHEN** the user types `Every  2nd  Tuesday`
- **THEN** the stored rule is `every 2nd tuesday` and the preview shows the next three second Tuesdays

#### Scenario: Weekday list
- **WHEN** the user enters `every mon, wed, fri`
- **THEN** the rule is accepted and the next occurrence is the first of those weekdays after the current due date

#### Scenario: Week interval on a weekday
- **WHEN** the user enters `every 2 weeks on sat`, `every 3 weeks on mon and thu` or `every week on tuesday`
- **THEN** the stored rules are `every 2 weeks on saturday`, `every 3 weeks on monday, thursday` and `every tuesday`, while `every 2 weeks on saturday after completion` and `every 2 months on monday` are rejected

#### Scenario: First and second weekday of the month
- **WHEN** a task with `every first weekday` is due 2026-02-02 and is completed, and a task with `every 2nd weekday` is due 2026-02-03 and is completed
- **THEN** the first is stored as `every 1st weekday` and becomes due Monday 2026-03-02, and the second becomes due Tuesday 2026-03-03, because 1 March 2026 is a Sunday and weekends are not counted

#### Scenario: Ordinal weekday of the month is a calendar pattern
- **WHEN** the user enters `every first weekday after completion` or `every 5th weekday`
- **THEN** the rule is rejected, while `every 4th weekday for 6 times` and `every first weekday until 2027-03-31` are accepted

#### Scenario: Same result on server and client
- **WHEN** the same rule and due date are evaluated by the server and by a client
- **THEN** both produce the same next occurrence date for every rule in the shared test vectors

#### Scenario: A weekday of one month every year
- **WHEN** a task due on 28 March 2027 has the rule `every last Sunday in March` and is completed on time
- **THEN** the stored rule is `every last sunday of march` and the next due date is 26 March 2028, the last Sunday of March that year

#### Scenario: Shared with calendars and imports
- **WHEN** a CalDAV client sends `FREQ=YEARLY;BYMONTH=11;BYDAY=4TH`, or a Todoist export has `every 4th Thursday of November`
- **THEN** the task's rule is `every 4th thursday of november`, and the same rule is served back as that RRULE

#### Scenario: Several days of the month
- **WHEN** the user enters `every 10th and 1st` on a task due 2026-10-01 and completes it on time twice
- **THEN** the stored rule is `every 1st, 10th`, and the task becomes due 2026-10-10 and then 2026-11-01

#### Scenario: Several days in a short month
- **WHEN** a task with `every 15th, 31st` is due 2027-02-15 and is completed on time
- **THEN** it becomes due 2027-02-28, and after that 2027-03-15

#### Scenario: Not a list of days
- **WHEN** the user enters `every 1st, 3rd tuesday`, `every 1st, last day` or `every 1st, 10th after completion`
- **THEN** the rule is rejected

#### Scenario: Several days with calendars
- **WHEN** a CalDAV client sends `FREQ=MONTHLY;BYMONTHDAY=1,15`
- **THEN** the task's rule is `every 1st, 15th`, and it is served back as that RRULE, while `FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=1,15` and `BYMONTHDAY=1,-1` stay as client data

### Requirement: A rule reads in the interface language
Wherever the web app shows a task's repeat rule as text (the Repeat segment of the When popover, the task's facts line, the Repeats chip of quick add and a proposed change in the assistant's review), it SHALL show the rule in words of the interface language, built from the parsed rule: the interval or pattern, then "after completion", the end date in the user's date format or the number of times when the rule has them. On its own line the rule SHALL start with a capital letter where the language has one; after other words (the facts line, the chip) it SHALL start small. Weekday and month names SHALL be those of the interface language, and an ordinal SHALL agree with its weekday where the language requires it. The stored rule SHALL stay the canonical English form and the Repeat field SHALL keep showing and accepting that form; a rule the app cannot parse SHALL be shown as stored. The words SHALL be derived on the device, offline included, and SHALL be written nowhere, so there is nothing to converge beyond the rule itself.

#### Scenario: Dutch
- **WHEN** the interface language is Dutch and a task's rule is `every 3 days after completion`
- **THEN** the Repeat segment reads "Om de 3 dagen na voltooiing", the task's facts line "om de 3 dagen na voltooiing", and the stored rule is unchanged

#### Scenario: Ordinal weekday
- **WHEN** the interface language is Italian and a task's rule is `every last sunday`
- **THEN** the rule reads "Ogni mese l’ultima domenica"

#### Scenario: Several weekdays every other week
- **WHEN** the interface language is English and a task's rule is `every 2 weeks on monday, thursday`
- **THEN** the rule reads "Every 2 weeks on Monday and Thursday"

#### Scenario: Ends
- **WHEN** the interface language is English and a task's rule is `every week for 10 times`
- **THEN** the rule reads "Every week, 10 times"

#### Scenario: Quick add
- **WHEN** the interface language is German and the user types "Filter wechseln jeden Montag" in quick add
- **THEN** the Repeats chip reads "jede Woche am Montag" and the task is created with the rule `every monday`

#### Scenario: A rule of a newer version
- **WHEN** a task's stored rule does not parse on this device
- **THEN** the rule is shown as stored

#### Scenario: Offline
- **WHEN** the device is offline and the user changes the interface language
- **THEN** every rule reads in the new language, and nothing is written or uploaded

#### Scenario: Several days of the month
- **WHEN** the interface language is English and a task's rule is `every 1st, 10th`
- **THEN** the rule reads "Every month on days 1 and 10"
