# note-links Specification (delta)

## ADDED Requirements

### Requirement: Links to people
While People is on, the `[[` picker SHALL also offer the user's saved people, matched by name and nickname and ranked with the other rows, in a group **People** after Projects, except in a note of a shared project, where no person SHALL be offered. Choosing one SHALL insert a link whose address is `?person=<id>`, stored, shown with the person's current name, updated, removed and degraded as links to other items are. Activating it SHALL open the person's page, and the address `?person=<id>` SHALL open that page from anywhere, the parameter being removed afterwards. While People is off, and for a person who is deleted or not on this device, the link SHALL read as its stored text in the muted tone and SHALL not be a link. People SHALL not appear in the notes graph or in Connections.

#### Scenario: Link a person
- **WHEN** the user types `[[ada` in a note and presses Enter on "Ada Rossi"
- **THEN** the note shows a link reading "Ada Rossi", its text holds `[Ada Rossi](?person=<id>)`, and activating the link opens the page of Ada Rossi

#### Scenario: Nickname
- **WHEN** a person "Margherita Conti" has the nickname "Marghe" and the user types `[[marghe`
- **THEN** the picker offers "Margherita Conti"

#### Scenario: Shared project
- **WHEN** the user types `[[ada` in a note of a shared project
- **THEN** no person is offered

#### Scenario: People off
- **WHEN** a note links to a person and the user turns People off
- **THEN** the link reads as its text in the muted tone and does nothing, `[[` offers no person, and turning People on again makes the link work

#### Scenario: Renamed
- **WHEN** a person linked from a note is renamed on another device
- **THEN** after sync the link reads the new name and the note is not written

### Requirement: Notes on a person's page
A person's page SHALL end with **Notes**, the linked references of the person, and **Unlinked mentions**, as two more groups under what is open with them, with the behaviour the two have at the end of a note, worked out on the device, offline and on encrypted accounts included. Unlinked mentions SHALL match the person's whole name. A note of a shared project SHALL be listed without **Link**. A person nobody wrote about SHALL show neither.

#### Scenario: Notes about someone
- **WHEN** the note "Lunch in May" links to Ada Rossi and the note "Trip" only names her
- **THEN** her page lists "Lunch in May" under Notes and counts one unlinked mention, "Trip", whose Link turns the name into a link

#### Scenario: Shared note
- **WHEN** a note of a shared project names Ada Rossi
- **THEN** it is listed under Unlinked mentions without Link

### Requirement: Links to people outside the app
On an account without end-to-end encryption, `get_person` SHALL return `linked_from`, the notes the caller can read that link to the person, as `get_note` does. In `links` of `get_note` and `get_task` a person SHALL be `available` only for a caller allowed to see people and only when that person is not hidden from AI apps; otherwise the answer SHALL be the one for a person who does not exist. The CLI SHALL offer `ot people notes <id|name>` (with `--json`) listing the notes that link to a person, and `ot notes links` SHALL list people a note links to, both computed on the user's machine; with an encrypted account and no unlocked profile they SHALL fail with `encryption_enabled`, exit 5. A script or an AI app that writes `[name](?person=<id>)` in a note SHALL make a link. An own export imported into an empty account SHALL keep links to people working.

#### Scenario: Assistant asks about someone
- **WHEN** an allowed assistant calls `get_person` for Ada Rossi, linked from the note "Lunch in May"
- **THEN** `linked_from` lists "Lunch in May" with kind `note`, its title inside `untrusted_text`

#### Scenario: Hidden person
- **WHEN** a note links to a person hidden from AI apps and an assistant calls `get_note` for it
- **THEN** the link is `available: false` with the text written in the note, as for a person who does not exist

#### Scenario: People not allowed
- **WHEN** the user has not let AI apps see their people and an assistant reads a note that links to a person
- **THEN** the link is `available: false`

#### Scenario: Terminal
- **WHEN** the user runs `ot people notes "Ada Rossi"`
- **THEN** it lists the notes that link to her, newest change first
