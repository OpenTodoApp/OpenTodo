## ADDED Requirements

### Requirement: A year of notes
Where Notes is on, the dashboard SHALL show "A year of notes" under "A year of done tasks": notes written per logical day for the 53 weeks ending today, whatever the period, in the same grid and shades. A note SHALL count on the logical day it was created when it has a title or text, is not a template, is not in the Trash, and is personal or in a project that is not shared and not in the Trash; a shelved note counts. The panel SHALL show no streak and no score; its summary SHALL give the total and the busiest day. It SHALL be absent when no note was written in those weeks.

#### Scenario: Writing shows up
- **WHEN** the user wrote two personal notes yesterday and one today in a project of their own
- **THEN** "A year of notes" shades yesterday and today, and its summary says 3 notes written, busiest day yesterday with 2

#### Scenario: Not counted
- **WHEN** the only notes in the last 53 weeks are a template, a note in the Trash, an empty daily note and a note in a shared project
- **THEN** "A year of notes" is not shown

#### Scenario: Notes off
- **WHEN** the workspace has Notes turned off
- **THEN** "A year of notes" is not shown, whatever notes exist
