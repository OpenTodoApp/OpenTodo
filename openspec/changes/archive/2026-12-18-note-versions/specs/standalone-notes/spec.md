## ADDED Requirements

### Requirement: Versions of a note

An open note SHALL offer **Versions**, listing from the server's history the versions that changed its text, newest first, with when, who and which device. Choosing one SHALL show its changes against the current text line by line, and **Restore this version** SHALL write that text back as a new edit. Offline the list SHALL say it needs a connection. A viewer SHALL see versions without Restore.

#### Scenario: Put back last week's budget
- **WHEN** the user opens Versions on "Kitchen budget", picks last Monday's version and chooses Restore this version
- **THEN** the note's text is Monday's again, the change syncs, and the newest version is the restore

#### Scenario: Offline
- **WHEN** the device is offline and the user opens Versions
- **THEN** the dialog says history needs a connection to the server
