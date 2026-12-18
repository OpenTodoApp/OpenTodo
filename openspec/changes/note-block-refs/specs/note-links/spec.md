## ADDED Requirements

### Requirement: Linking one line of a note

The `[[` and `![[` pickers SHALL also list, under **Lines**, paragraphs and list items of other notes holding every typed word (three letters or more). Choosing one SHALL insert a link to that line, or with `![[` show that line in place. The Markdown SHALL be `[Title#^<mark>](?note=<id>)` or `![Title#^<mark>](?note=<id>)`, a link to the note. A link to a line SHALL read as the note's title and the line's first words; opening it SHALL open the note on that line.

#### Scenario: Linking a decision
- **WHEN** the user types `[[ship friday` in "Weekly review" and picks the line "We ship on Friday" of "Team meeting"
- **THEN** the review holds a link reading "Team meeting › We ship on Friday", and opening it shows "Team meeting" with that line highlighted

#### Scenario: Showing one task in place
- **WHEN** the user types `![[call anna` and picks the checklist item "Call Anna" of "Kitchen plan"
- **THEN** the note shows that item alone, with its box, and ticking it in "Kitchen plan" shows it ticked here after sync

### Requirement: A line's mark

A chosen line without a mark SHALL get ` ^` and six letters or digits at its end, written into its note as an ordinary edit; a line with a mark SHALL keep it. The editor SHALL hide the mark unless the caret is on its line, and rendered Markdown SHALL never show it. When the mark is gone, a link SHALL read and open as a link to the note and an embed SHALL show the whole note.

#### Scenario: Editing around the line
- **WHEN** words are added before the linked line in "Team meeting"
- **THEN** the link still opens on that line

#### Scenario: The line is deleted
- **WHEN** the linked line is deleted from "Team meeting"
- **THEN** the link reads "Team meeting" and opens the note at its start
