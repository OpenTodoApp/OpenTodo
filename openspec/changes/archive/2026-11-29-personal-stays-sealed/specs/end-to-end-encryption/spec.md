## ADDED Requirements

### Requirement: Personal projects stay sealed on the device
For an encrypted account, a device SHALL keep sealing the content of every project it holds as personal: the project's own fields and those of its tasks, sections, notes, custom fields, routines, comments, time entries and attachments, file bytes included. A device SHALL hold a project as personal once content of the project, of one of its tasks or of one of its sections has passed through it sealed under the account key, uploaded by the device when it created the project or received and authenticated, once it has sealed import content for the project, and, when the person turns encryption on on the device, for every project the device then holds without a membership. A held project SHALL stay personal on that device at upload, when it encrypts a new file, in the re-write job and in its catch-up. The device SHALL keep the list of held projects in its local data only, never in an operation or a request, bound to the account key it was built under: a device that unlocks with another account key SHALL start a new list. Only the person's own action on the device SHALL return held projects to plaintext: turning encryption off there (also after a missing key record, or without the key) SHALL forget the list, and the screen offering it SHALL say that this device's projects are then written in plaintext. A device SHALL take the project scopes a sync response carries into account before it applies that response's operations. Projects shared before encryption was turned on and projects another account shares with the person SHALL stay plaintext for every member as before.

Offline, the list is kept with the device's other local data and edits are sealed when they are uploaded. Sealed values converge under per-field last-writer-wins like any other ciphertext, and every unlocked device of the account decrypts them.

#### Scenario: Seals edits of a held project
- **WHEN** a device holds the project "Home" as personal, the person edits a task title, a note, a section name and a comment there, and the project's scope changes in a sync response before those edits are uploaded
- **THEN** every one of those operations is uploaded as a ciphertext envelope and the device shows the text as written

#### Scenario: Seals after a scope change
- **WHEN** "Home"'s scope has changed in a sync response and the person then edits a task, attaches a file and adds a comment there
- **THEN** the content operations are ciphertext and the file's bytes are uploaded encrypted

#### Scenario: The re-write job keeps held projects sealed
- **WHEN** a new device of the account syncs "Home", whose content arrives sealed, and runs the catch-up of the re-write job, whatever scope the sync response gives "Home"
- **THEN** the device holds "Home" as personal and uploads none of its content in plaintext

#### Scenario: Shared projects stay plaintext
- **WHEN** a device of an encrypted account syncs a project another account shares with the person, also when an exchange stops after the project's rows arrived
- **THEN** the project's content stays plaintext on every member's device and in every upload from this device

#### Scenario: The person turns encryption off
- **WHEN** the person turns encryption off on the device and later shares "Home"
- **THEN** the device forgets its list, "Home"'s content is uploaded in plaintext for every member, and turning encryption on again later keeps "Home" plaintext while it is shared

#### Scenario: A list built under another key
- **WHEN** encryption was turned off and on again on another device while this one was offline, and this device unlocks with the new account key
- **THEN** it starts a new list, and a project shared meanwhile stays plaintext

#### Scenario: Re-sending keeps held projects sealed
- **WHEN** the device re-sends its local fields after a server restore and the restored server gives "Home" another scope
- **THEN** every content value of "Home" in the re-send is a ciphertext envelope
