## MODIFIED Requirements

### Requirement: A habit's page as a dashboard
While Habits is on, a habit's page SHALL show its numbers as tiles: the current streak, the best streak, the strength with a bar in the habit's colour, the last 30 days as kept days of the due ones, and the **Total** kept days over the habit's lineage (done, tiny and partial days; skipped and open records never count), read as "{n} day" or "{n} days". It SHALL show the month, a **By weekday** chart and the year, side by side from 1024 px. The weekday chart SHALL show, per weekday from the first day of the week, the share of that weekday's due days kept in the last 12 weeks, and SHALL be readable as a list with one entry per weekday ("Monday, 9 of 12"). Everything SHALL be derived from the device's rows, offline too, and the page SHALL keep every control it had.

#### Scenario: The weak day
- **WHEN** the person opens Run, kept on most Mondays and Wednesdays and missed on most Fridays
- **THEN** the By weekday chart's Friday bar is the shortest and reads, for example, "Friday, 3 of 12"

#### Scenario: The numbers
- **WHEN** Read was kept 26 of its last 30 days and runs 22 days
- **THEN** the tiles read 22 days, the best streak, the strength and "26 of 30"

#### Scenario: The total kept days
- **WHEN** Run has 94 done days, 3 tiny days, 2 partial amount days and 2 skipped days in its lineage
- **THEN** the Total tile reads "99 days"

### Requirement: Check-ins on the habit's page
A habit's page SHALL list its records that have a note under **Check-ins with a note** (its count read as "{n} check-in with a note" or "{n} check-ins with a note"), newest first, each with its date, its state (done, tiny or skipped) and the note, paged by 20, rendered from the device's rows, offline too. Each entry SHALL open that day's note for editing. Days with a note SHALL show a small mark in the thread and the month grid, announced as part of the day ("Monday 9 November, done, with a note").

#### Scenario: A month of runs
- **WHEN** Run has 12 records with a note in October
- **THEN** the page lists them newest first, its heading reads "Check-ins with a note" with count "12", and the grid marks those 12 days

#### Scenario: Screen reader
- **WHEN** a screen reader user reaches a day with a note in the grid
- **THEN** it is announced with its date, its state and "with a note"
