## ADDED Requirements

### Requirement: Personal projects stay sealed on the device
For an encrypted account, a device SHALL keep sealing the content of every project it holds as personal: the project's own fields and those of its tasks, sections, notes, custom fields, routines, comments, time entries and attachments, file bytes included. A device SHALL hold a project as personal when it uploads the project's creation in the person's own scope; when encryption turns on for the device, for every project it then holds without a membership, a project the device created counting as held whatever owner a membership names; when content of the project or of one of its tasks, sections, comments, notes or time entries arrives sealed and authenticated under the account key, a note's or time entry's only while it is the field's current value; and when it seals import content for the project. A device that does not hold the key yet when encryption turns on SHALL keep the projects it held then and add them when it unlocks. A held project SHALL stay personal on that device at upload, when it encrypts a new file, in the re-write job and in its catch-up. The device SHALL keep the list of held projects in its local data only, never in an operation or a request, bound to the account key it was built under, and SHALL use it whether the device is locked or not: only an unlock with another account key SHALL start a new list. Only the person's own action on the device SHALL return held projects to plaintext: turning encryption off there (also after a missing key record, or without the key) SHALL forget the list, and the screen offering it SHALL say that this device's projects are then written in plaintext. A device SHALL take the project scopes a sync response carries into account before it applies that response's operations. Projects shared before encryption was turned on and projects another account shares with the person SHALL stay plaintext for every member as before.

Offline, the list is kept with the device's other local data and edits are sealed when they are uploaded. Sealed values converge under per-field last-writer-wins like any other ciphertext, and every unlocked device of the account decrypts them.

#### Scenario: Seals edits of a held project
- **WHEN** a device holds the project "Home" as personal, the person edits a task title, a note, a section name and a comment there, and the device's memberships change before those edits are uploaded
- **THEN** every one of those operations is uploaded as a ciphertext envelope and the device shows the text as written

#### Scenario: Seals after a scope change
- **WHEN** the device's memberships have changed and the person then edits a task, attaches a file and adds a comment there
- **THEN** the content operations are ciphertext and the file's bytes are uploaded encrypted

#### Scenario: The re-write job keeps held projects sealed
- **WHEN** a new device of the account syncs "Home", whose notes and comments arrive sealed, and runs the catch-up of the re-write job, whatever memberships the device holds
- **THEN** the device holds "Home" as personal, uploads none of its content in plaintext, and later note and comment edits there are ciphertext

#### Scenario: Held before encryption was turned on elsewhere
- **WHEN** a device that holds "Home" learns that another device turned encryption on, unlocks, and its memberships change afterwards
- **THEN** its later edits in "Home" are ciphertext

#### Scenario: A project the device created
- **WHEN** the person turns encryption on on the device that created "Home", whatever owner a membership for "Home" names
- **THEN** the device holds "Home" as personal and its later edits there are ciphertext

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
- **WHEN** the device re-sends its local fields after a server restore, whatever memberships it then holds
- **THEN** every content value of "Home" in the re-send is a ciphertext envelope

## MODIFIED Requirements

### Requirement: Catch-up after the job gains kinds
A device SHALL remember which entity kinds its last complete run of the re-write job covered. When the account encrypts, the device is unlocked, the key record is present, no job is stored, and the remembered list lacks a kind the job now covers (or the device never ran the job), the device SHALL run the encrypt job once at the end of its next exchange that pulled every operation and emptied its outbox, and upload the result. It SHALL skip every value the server already holds as ciphertext, never write a value back as plaintext while the account encrypts, and record the current list when the run completes, so a further exchange writes nothing. A device that holds the key of an account that no longer encrypts SHALL run the decrypt job the same way. A locked device SHALL wait until it is unlocked; an offline device until its next complete exchange.

#### Scenario: Account that turned encryption on with the older job
- **WHEN** an account turned encryption on with a release whose job missed time entries, and a device of the account is updated and unlocked
- **THEN** at the end of its next complete sync the device re-writes the time entry notes the server holds in plaintext, uploads them as ciphertext, writes nothing for tasks already encrypted, and a further sync writes nothing

#### Scenario: Two devices updated at once
- **WHEN** two unlocked devices of the account run the catch-up concurrently
- **THEN** both re-write the same plaintext, the server's current value of each field is ciphertext that decrypts to the same text on both devices, and neither runs the catch-up again

#### Scenario: Locked device
- **WHEN** the updated device is locked
- **THEN** nothing is re-written or uploaded until the user unlocks it, and then the catch-up runs after the next complete sync

#### Scenario: Only encrypting while the account encrypts
- **WHEN** the catch-up runs and the device holds a note that an older app sealed in a shared project
- **THEN** it writes nothing for that note

#### Scenario: Account that never encrypted
- **WHEN** a device of an account that never turned encryption on syncs
- **THEN** the catch-up writes nothing
