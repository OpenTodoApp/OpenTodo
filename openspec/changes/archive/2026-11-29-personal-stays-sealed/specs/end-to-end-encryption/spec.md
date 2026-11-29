## ADDED Requirements

### Requirement: Personal projects stay sealed on the device
For an encrypted account, a device SHALL keep sealing the content of every project it holds as personal: the project's own fields and those of its tasks, sections, notes, custom fields, routines, comments, time entries and attachments, file bytes included. Once the device has held a project as personal while the account encrypts, or has sealed content for it, the project SHALL stay personal on that device whatever memberships later sync responses carry: at upload, when it encrypts a new file, in the re-write job and in its catch-up. The device SHALL remember these projects in its local data only, never in an operation or a request, and SHALL record every project it holds as personal before each upload. Only the person's own action on the device SHALL return them to plaintext: turning encryption off there (also after a missing key record, or without the key) SHALL forget the list, and turning encryption on again SHALL start a new one. A project the device first receives together with its membership, a project shared before encryption was turned on, and a project another account shares with the person SHALL stay plaintext for every member as before.

Offline, the list is kept with the device's other local data and edits are sealed when they are uploaded. Sealed values converge under per-field last-writer-wins like any other ciphertext, and every unlocked device of the account decrypts them.

#### Scenario: A membership between the edit and the upload
- **WHEN** a device holds the project "Home" as personal, the person edits a task title, a note, a section name and a comment there, and the next sync response lists a membership for "Home" before those edits are uploaded
- **THEN** every one of those operations is uploaded as a ciphertext envelope and the device shows the text as written

#### Scenario: Later edits stay sealed
- **WHEN** the device has received a membership for "Home" and the person then edits a task, attaches a file and adds a comment there
- **THEN** the content operations are ciphertext, the file's bytes are encrypted, and neither the re-write job nor its catch-up writes any of "Home"'s content back as plaintext

#### Scenario: A project first received as shared
- **WHEN** a new device of an encrypted account syncs a project another account shares with the person
- **THEN** the project's content stays plaintext on every member's device and in every upload from this device

#### Scenario: The person turns encryption off
- **WHEN** the person turns encryption off on the device and later shares "Home"
- **THEN** the device forgets its list, "Home"'s content is uploaded in plaintext for every member, and turning encryption on again later keeps "Home" plaintext while it is shared

#### Scenario: Re-sending after a server restore
- **WHEN** the device re-sends its local fields after a server restore and the restored server lists a membership for "Home"
- **THEN** every content value of "Home" in the re-send is a ciphertext envelope
