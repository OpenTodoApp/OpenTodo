# notes-presence Specification

## Purpose
Writing together in a shared note: who else has it open, and where each of them is writing, while it happens.

## Requirements

### Requirement: Seeing who else is in a note
While a note in a project with more than one member is open for editing, the editor SHALL show one avatar per other person who has the same note open, at most five followed by "+n", labelled "Also here: names"; the person's own other tabs and devices SHALL NOT be shown. A personal note, a read-only view and a task's notes SHALL NOT take part, and no caret or text of them SHALL leave the device for this purpose.

#### Scenario: Two people in a note
- **WHEN** Ada and Bea, members of the same project, both open its note "Trip"
- **THEN** each sees the other's avatar above the note

#### Scenario: A personal note
- **WHEN** Ada opens a note that is in no project
- **THEN** no presence request is made and no avatars show

#### Scenario: Leaving
- **WHEN** Bea closes the note, or her device goes quiet for 40 seconds
- **THEN** her avatar and caret disappear from Ada's note

### Requirement: Seeing where the others write
Each other person's caret SHALL be drawn in the text as a thin line in their avatar colour with their name above it. A device SHALL say where its caret is when it moves, at most five times a second, and every 15 seconds while the note is open. The caret SHALL be placed by the text around it, so it stays at the same words when the copies of the note differ.

#### Scenario: A caret follows the words
- **WHEN** Bea's caret is before "about" in "Call Ada about the trip" and Ada's copy has one more line above
- **THEN** Ada sees Bea's caret before "about"

### Requirement: Presence on the server
`PUT /api/v1/notes/{id}/presence` SHALL record the calling editor in the note for 40 seconds and answer the others; `DELETE` SHALL remove it. Only a person who can see the note SHALL be able to join. Each change SHALL be sent as a `presence` live-update event to the other people in the note. The server SHALL keep presence in memory only, at most 1 KB of state per editor and 24 editors per note (`409 limit_reached` beyond), and SHALL limit a person to 600 calls a minute.

#### Scenario: A note the caller cannot see
- **WHEN** a person who is not a member of the note's project sends PUT presence for it
- **THEN** the answer is 404 and nobody is told
