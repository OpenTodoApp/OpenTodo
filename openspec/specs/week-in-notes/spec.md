# week-in-notes Specification

## Purpose
What a week of notes adds up to, offered in the weekly review and reviewed before it lands.

## Requirements

### Requirement: Summing up the week's notes
When the assistant is on the server, enabled, available and consented, and at least one standalone note changed in the last seven days, the weekly review's Notes step SHALL offer Sum up with the number of those notes. It SHALL count live notes of the current workspace changed on one of the last seven days, daily notes included, and SHALL leave out templates, shelved and empty notes. Without the assistant, or with no such note, it SHALL NOT show.

#### Scenario: Offered
- **WHEN** Ada opens the Notes step after changing three notes this week, with the assistant on
- **THEN** the step shows "Sum up 3 notes of this week"

#### Scenario: No assistant
- **WHEN** the assistant is off
- **THEN** the Notes step shows only the notes to look at again

### Requirement: The proposal
Sum up SHALL send one assistant turn with the notes as untrusted pasted material, each under its title and link, at most 3,000 characters a note and 24,000 in all. The turn SHALL propose a new note titled "Week in notes" with the week's dates, holding what the notes were about with links to them and the questions they leave open, and SHALL propose up to seven tasks for what they say to do that is not a task yet. The proposal SHALL always be shown for review; nothing SHALL change before the person applies it.

#### Scenario: Review first
- **WHEN** Ada chooses Sum up
- **THEN** the assistant shows a proposal with the note and the tasks, and none exists until she applies it
