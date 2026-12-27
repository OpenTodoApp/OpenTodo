## ADDED Requirements

### Requirement: Journal

While Daily notes is on, the Notes sidebar SHALL offer **Journal** under Today's note, opening `/notes/journal`: a month whose days with a daily note carry a dot, then the daily notes newest first, each with its day and text, ten at first and more on request, and a Today's note button while today has none. A day's title SHALL open its note. A daily note's header SHALL offer the same month, where a pick opens that day. Reading the journal or picking a day SHALL write nothing.

#### Scenario: Days stacked
- **WHEN** the user has notes for 10 and 12 November and a note "Recipes", and opens Journal
- **THEN** the journal shows 12 November then 10 November with their text, and not "Recipes"

#### Scenario: Pick a day
- **WHEN** the user opens the calendar in the note of 12 November and picks 3 November, which has no note
- **THEN** the draft of 3 November opens and nothing is written

### Requirement: Links to a day

While Daily notes is on, the `[[` picker SHALL offer, first, the daily note of the day its text names: today, tomorrow or yesterday in the app's language or English (from two letters), or a date quick add reads. Picking it SHALL write that day's note when it has none and insert a link to it, named by its date; a relative word SHALL be read once, when the link is made.

#### Scenario: See you tomorrow
- **WHEN** on Friday 18 December the user types "[[tomor" in a note and picks Saturday 19/12/2026
- **THEN** the note of 19 December exists with its template, and the link reads Saturday 19/12/2026 and opens it, also next week

#### Scenario: Not a day
- **WHEN** the user types "[[friday review"
- **THEN** the picker offers no day, only the notes, tasks and projects that match
