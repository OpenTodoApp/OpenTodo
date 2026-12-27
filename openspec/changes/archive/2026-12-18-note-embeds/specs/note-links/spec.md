## ADDED Requirements

### Requirement: Showing a note in place

In a note, typing `![[` or choosing **Embed note…** in the `/` menu SHALL open the link picker over notes; choosing one SHALL show that note in place, read-only and with its current text, on a line of its own. A menu on the embed SHALL choose the whole note or one heading's section. The Markdown SHALL be `![Title](?note=<id>)` or `![Title#Heading](?note=<id>)` alone on a line, and SHALL count as a link to the note.

#### Scenario: A section in a weekly review
- **WHEN** the user types `![[Kitchen` in the note "Weekly review", picks "Kitchen plan" and then its heading "Budget"
- **THEN** the review shows the Budget section of "Kitchen plan", and the projection holds `![Kitchen plan#Budget](?note=<id>)`

#### Scenario: The original changes
- **WHEN** the Budget section of "Kitchen plan" is edited on another device
- **THEN** after sync the review shows the new text without being edited itself

### Requirement: Embeds stay bounded

An embed of a note that is missing, in the Trash or out of reach SHALL read as its label in the muted tone. Embeds SHALL go at most two levels deep, and a note SHALL never be shown inside itself.

#### Scenario: A note embedding itself
- **WHEN** a note contains an embed of itself
- **THEN** the embed shows the note's header without its text
