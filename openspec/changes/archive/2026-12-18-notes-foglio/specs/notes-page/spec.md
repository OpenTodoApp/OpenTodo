## ADDED Requirements

### Requirement: Notes list with snippets

Each row of the notes list SHALL show the note's title, when it last changed, up to two lines of its text as plain text and its project, on a computer and on a phone.

#### Scenario: A note's row
- **WHEN** the note "Budget 2027" in the project Home starts with "Kitchen 5 600 €"
- **THEN** its row shows the title, the time, "Kitchen 5 600 €…" on at most two lines and Home

### Requirement: Open notes as tabs

On a computer the docked note SHALL show the notes left open on this device as tabs in place of its heading, at most five, the open note always among them, each named by its current title. Choosing a tab SHALL open its note; closing the open note's tab SHALL open the next tab, or return to the list when none is left.

#### Scenario: Back to an earlier note
- **WHEN** the user opens "Budget 2027", then "Books for the winter", then chooses the tab "Budget 2027"
- **THEN** "Budget 2027" opens and both tabs stay
