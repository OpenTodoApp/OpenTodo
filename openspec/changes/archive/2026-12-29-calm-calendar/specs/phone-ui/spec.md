## ADDED Requirements

### Requirement: Empty days on the phone's Week
Below 640 px, in the Week drawn as a list of days, days in a row that have nothing to show (no task, projection, event or deadline under the Calendar's current choices) SHALL be one quiet line: the first and last day's short names and dates joined by a dash, or one day's full name and date when it stands alone, then "Nothing planned" in the faint tone. A day with something to show SHALL keep its heading and its rows in one card, today's heading in the accent with "Today" beside it. Activating an empty line SHALL open quick add with its first day as the date. The line SHALL be announced with every date it covers. It is drawn from local rows only and works offline; two devices holding the same rows draw the same lines.

#### Scenario: Two empty days
- **WHEN** a 390 px phone shows the week of 21 December, and the 21st and 22nd have nothing while the 23rd has a task
- **THEN** the list starts with one line "Mon 21 – Tue 22 · Nothing planned", then the heading "Wednesday 23" with its task

#### Scenario: Add on an empty day
- **WHEN** the user taps the line "Thursday 24 · Nothing planned"
- **THEN** quick add opens with the 24th as the date

#### Scenario: A day fills up
- **WHEN** a task is added to the 22nd on another device and the phone syncs
- **THEN** the line becomes "Monday 21 · Nothing planned" followed by the heading "Tuesday 22" and its task
