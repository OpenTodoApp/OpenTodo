# end-to-end-encryption Specification

## Purpose
Lets a user encrypt the content of their tasks and projects on their own devices so that the server, its backups and server-side integrations hold only ciphertext, while the existing field-level operation log and convergence rules carry that ciphertext unchanged.

## Requirements

### Requirement: Opt-in enablement with passphrase and recovery key
A signed-in user SHALL be able to enable encryption from Settings. The device SHALL generate a random account key, wrap it with a key derived from a passphrase of at least 12 characters and with a random recovery key shown once, and store only wrapped keys and derivation parameters through `PUT /api/v1/encryption/keys`. The server SHALL never receive the passphrase, account key or recovery key. Enablement needs the network; the key record is server-authoritative and versioned.

#### Scenario: Enable on one device
- **WHEN** the user chooses a passphrase, saves the recovery key and confirms the acknowledgement that lost keys mean lost content
- **THEN** the key record is stored, the profile reports `encryption.enabled: true`, and the device holds the unwrapped key locally

#### Scenario: Server holds only wrapped material
- **WHEN** the stored key record is inspected on the server
- **THEN** it contains wrapped keys, salts and derivation parameters only, from which the content cannot be decrypted without the passphrase or recovery key

#### Scenario: Anonymous or concurrent set-up
- **WHEN** a request without credentials calls any encryption route, or a second device tries to create a key record while one already exists
- **THEN** the response is a 401 `unauthorized` error for the anonymous request and a 409 `encryption_conflict` error for the second device, whose client then prompts for the existing passphrase instead

### Requirement: Encrypted and plaintext fields
For an encrypted account the device SHALL encrypt the user-written text of its personal scope (task title, description and calendar extras; project names, descriptions and notes; label and section names; saved view names and queries; comment bodies; time entry notes; attachment names, types and links; the review record's line for tomorrow) and the bytes of its attachment files before they leave the device. A task's `origin` SHALL be encrypted as one whole value (the object serialised, then encrypted into one ciphertext string), because its `title`, `url` and `id` name the page, mail or issue; the server accepts that string wherever it accepts the object. Scheduling, ordering and structure fields SHALL stay plaintext, including the review record's times and focus and a time entry's `task_id`, `user_id`, `started_at`, `ended_at`, `device_id`, `created_at` and `deleted_at`; shared projects SHALL NOT be encrypted. The split SHALL be documented.

#### Scenario: Plaintext fields
- **WHEN** an encrypted account changes `due`, `priority`, `completed_at`, `deleted_at`, `created_at`, `position`, `project_id`, `parent_id`, `section_id`, a task's `labels` id list, a project's `color` or `archived`, or a time entry's `started_at` or `ended_at`
- **THEN** the operations carry plaintext values

#### Scenario: Title is ciphertext, due date is not
- **WHEN** an encrypted account creates a task "Dentist" due tomorrow
- **THEN** the operations sent to the server carry a ciphertext string for `title` and the plaintext `{date}` object for `due`

#### Scenario: Label names encrypted, label assignments plaintext
- **WHEN** an encrypted account has labels `home` and `errand` and a task carries both
- **THEN** each label's `name` operation carries a ciphertext string and the task's `labels` operation carries the two label ids, so the server sees the count and the assignment but not the names

#### Scenario: Shared project stays plaintext
- **WHEN** an encrypted account edits a task in a project shared with other accounts
- **THEN** the operation carries the plaintext title, readable by every member

#### Scenario: Project note is ciphertext
- **WHEN** an encrypted account writes a note on one of its own projects
- **THEN** the `description` and `notes_doc` operations carry ciphertext strings, the `notes_doc` ciphertext fits the document size limit, and the project's `position` stays plaintext

#### Scenario: Attachment in the personal scope
- **WHEN** an encrypted account attaches `receipt.pdf` to a task in its Inbox
- **THEN** the `name`, `mime` and `url` operations carry ciphertext, `size`, `sha256` and `encrypted: true` are plaintext, the uploaded bytes are a chunked authenticated ciphertext bound to the attachment id, and the server serves them as opaque bytes

#### Scenario: Attachment in a shared project
- **WHEN** an encrypted account attaches a file to a task of a project another account shares with it
- **THEN** the metadata and the bytes are plaintext, readable by every member

#### Scenario: Attachment opened on another device
- **WHEN** an unlocked device of the account downloads the encrypted attachment
- **THEN** it decrypts chunk by chunk with the account key, verifies every chunk, and shows the file; a chunk that fails authentication makes the whole file "undecryptable" and nothing partial is shown

#### Scenario: Line for tomorrow is ciphertext, the close time is not
- **WHEN** an encrypted account closes the day with the note "Call the bank"
- **THEN** the review record's `tomorrow_note` operation carries a ciphertext string and its `closed_at` operation the plaintext time, the server never sees the note, and purging history removes superseded notes like any content field

#### Scenario: Origin is one ciphertext
- **WHEN** an encrypted account captures `https://example.org/post` from the share sheet
- **THEN** the `origin` operation carries one ciphertext string, the server stores and serves it unchanged, another unlocked device shows the chip with the host and opens the page, and `origin: url` matches on both devices

#### Scenario: Time entry note in the personal scope
- **WHEN** an encrypted account logs 30 minutes on an Inbox task with the note "call with the client"
- **THEN** the `note` operation carries ciphertext while `started_at` and `ended_at` are plaintext, so the server's CSV and the MCP tool show the minutes and "[encrypted]" for the note, and another unlocked device shows the note in the task's Time entries

### Requirement: Encrypted custom fields
For an encrypted account the device SHALL also encrypt, in its personal scope, custom field names and choice options and every string value of a custom field (text, link, date and choice), like other user-written text (OpenSpec `custom-fields`). Number and checkbox values SHALL stay plaintext, like `priority`.

#### Scenario: Custom field name and values
- **WHEN** an encrypted account defines a choice field "Client" with options "Acme" and "Globex" and sets a task's Client to "Acme" and its Cost to 120
- **THEN** the field's `name` and `options` operations and the task's Client value carry ciphertext, the Cost value carries the plaintext number 120, and the API and assistant tools show the string values as the encrypted placeholder

#### Scenario: Number and checkbox values stay plaintext
- **WHEN** an encrypted account sets a task's number field to 120 and its checkbox field to on
- **THEN** the two value operations carry the plaintext number 120 and `true`

### Requirement: Transport through the unchanged operation log
Ciphertext SHALL be a string value beginning with a version prefix, carrying the nonce, the authenticated ciphertext and a binding to the entity, id and field it belongs to. From format version 2 (`enc:v2:`) it SHALL also carry a stamp, in the clear and in the authenticated data, equal to the timestamp of the operation that carries it. The server SHALL validate, store and serve such operations as any other string value, and SHALL additionally refuse a version 2 value whose stamp differs from its operation's timestamp; the operation schema, limits and sync endpoint SHALL NOT change otherwise. A value whose binding does not match where it is found SHALL be shown as undecryptable, never as another field's content.

#### Scenario: Server accepts ciphertext as an ordinary value
- **WHEN** an encrypted device syncs operations with ciphertext titles
- **THEN** the server applies them under the existing validation and the response reports them as applied

#### Scenario: Ciphertext too large
- **WHEN** a description's ciphertext exceeds the existing per-value limit
- **THEN** the sync request is refused with the existing 400 `invalid_op` error and the client shows which item is too long

#### Scenario: Ciphertext moved to another field
- **WHEN** a value encrypted for one task's `title` is presented under another task or field
- **THEN** the client renders an "undecryptable" placeholder for that field and keeps the operation

#### Scenario: Stamp and timestamp differ on upload
- **WHEN** a sync push carries a version 2 title whose stamp is not the operation's timestamp
- **THEN** the server refuses that operation as `invalid_op` with detail `stamp_mismatch`, stores nothing for it, and applies the rest of the batch

#### Scenario: A version 2 operation from a clock far ahead
- **WHEN** a sync push carries a version 2 value more than five minutes ahead of the server's clock, from a client that did not declare the `clock_skew` feature
- **THEN** the server refuses it as `clock_skew` instead of moving its timestamp, and the client stamps and seals it again

### Requirement: Convergence on ciphertext
Field-level last-writer-wins SHALL apply to ciphertext unchanged: for each field the operation with the greatest timestamp (ties by device id) wins on every device and on the server. Two ciphertexts of the same plaintext differ, and devices SHALL never compare values to decide a winner. Re-applying the same operation SHALL leave state unchanged.

#### Scenario: Concurrent edits of the same encrypted field
- **WHEN** two unlocked devices change the same title offline and both sync
- **THEN** every device decrypts and shows the title written with the greater timestamp, identical whichever device synced first

#### Scenario: Concurrent edits of an encrypted and a plaintext field
- **WHEN** device A changes a task's title while device B changes its due date, both offline, and both sync
- **THEN** both devices show the new title and the new due date

#### Scenario: Duplicate delivery
- **WHEN** an encrypted operation is delivered twice
- **THEN** the state after the second delivery equals the state after the first

### Requirement: Device enrolment, locking and offline use
A device that signs into an encrypted account without the key SHALL ask for the passphrase (or recovery key) before its first sync and SHALL keep the unwrapped key in browser storage in a non-exportable form. Operations are encrypted when created and decrypted when applied, so an unlocked device works fully offline, and queued offline edits are already ciphertext when uploaded. The user SHALL be able to lock a device, which discards the local key and pauses sync until unlocked.

#### Scenario: New device
- **WHEN** a user signs in on a new device and enters the correct passphrase
- **THEN** the device syncs, shows decrypted content, and later opens offline without asking again

#### Scenario: Wrong passphrase
- **WHEN** the entered passphrase cannot unwrap the key
- **THEN** the device shows an error without starting sync, and after 5 failures within a minute delays further attempts

#### Scenario: Offline edits on an unlocked device
- **WHEN** an unlocked device edits titles offline and later reconnects
- **THEN** the uploaded operations contain only ciphertext for content fields and other devices decrypt them

#### Scenario: Locked device receives operations
- **WHEN** a locked device regains the network
- **THEN** no operations are pulled or pushed until the device is unlocked, and the sync status reads "locked"

### Requirement: Passphrase change and recovery
The user SHALL be able to change the passphrase, which re-wraps the account key without re-encrypting content and updates the key record on the server, and to reset a forgotten passphrase with the recovery key, which also issues a new recovery key. Both actions require the network and a fresh re-authentication, and other devices SHALL keep working with their cached key. Losing both passphrase and recovery key SHALL be stated as unrecoverable; the server SHALL offer no reset.

#### Scenario: Change passphrase
- **WHEN** the user changes the passphrase on one device
- **THEN** a new device unlocks with the new passphrase, existing unlocked devices are unaffected, and no content operation is created

#### Scenario: Reset with recovery key
- **WHEN** the user enters the recovery key and a new passphrase
- **THEN** the key record is re-wrapped, a new recovery key is shown once, and the old recovery key no longer works

#### Scenario: Both lost
- **WHEN** the user has neither passphrase nor recovery key
- **THEN** Settings states that encrypted content cannot be recovered and offers only to disable encryption by deleting the key record and the encrypted content

### Requirement: Migration of existing data and history purge
Enabling encryption SHALL re-write every content field as ciphertext through ordinary operations, with progress, resumable, and re-upload each personal file as an encrypted attachment replacing the old one. Plaintext later found by an unlocked device SHALL be encrypted on its next sync. `POST /api/v1/encryption/purge-history` SHALL delete superseded plaintext content operations. Disabling SHALL re-upload files decrypted, delete the key record, then re-write content.

#### Scenario: Enable on an account with existing tasks
- **WHEN** a user with 500 tasks enables encryption
- **THEN** 500 title operations plus description and label operations are created with new timestamps, progress is shown, and after sync the server holds ciphertext for every content field

#### Scenario: Plaintext written through the API
- **WHEN** a script creates a task with a plaintext title through the REST API and an unlocked device syncs
- **THEN** the device shows the task, re-writes the title as ciphertext, and the server's current value becomes ciphertext

#### Scenario: Purge history
- **WHEN** the user runs the purge after enabling
- **THEN** superseded operations of content fields are removed on the server, every device still converges on the current values, and a notice reminds the user that earlier backups may contain plaintext

#### Scenario: Purge errors
- **WHEN** a request without credentials, or an account without a key record, calls the purge route
- **THEN** the response is a 401 `unauthorized` error for the anonymous request and a 409 `encryption_disabled` error for the account without encryption

#### Scenario: Enable with existing attachments
- **WHEN** a user with 40 attached files enables encryption
- **THEN** the migration downloads, encrypts and re-uploads each file as a new encrypted attachment, removes the plaintext one, shows "n of 40 files", resumes where it stopped after an interruption, and a device that syncs meanwhile sees each task's attachment change once

#### Scenario: Disable with encrypted attachments
- **WHEN** the user disables encryption
- **THEN** every encrypted file is re-uploaded decrypted and the key record is deleted only after the last file is confirmed, so no attachment becomes unreadable

#### Scenario: Migration offline
- **WHEN** the device loses the network during the file re-upload
- **THEN** the content operations already queued stay queued, the files not yet re-uploaded keep their old form, and the job continues when the network returns

### Requirement: Consequences for server-side reads and integrations
For an encrypted account, REST collections and the export SHALL return ciphertext for content fields, and the export SHALL include the wrapped key record; plaintext REST writes are accepted and encrypted later. The profile SHALL expose `encryption: {enabled, keyVersion}`. Server-side integrations SHALL treat content fields as opaque and be disabled or limited where they need content; project sharing SHALL be refused for an encrypted account, and so SHALL adding a member or a group to a workspace the account owns, creating a workspace invite link and granting a group a role on its projects. An encrypted account MAY create, rename and delete its own workspaces and move its projects, labels, views and tasks between them: workspace names, icons and colours are server-side data in plaintext like project membership, and everything inside a workspace stays encrypted under the account key. An encrypted account MAY be a member of another account's workspaces and groups and of their shared projects, which are plaintext as today. The one exception SHALL be an MCP tool call answered through a device the user opted in to answer AI connectors: the device decrypts or encrypts the values that call needs, the server never holds the key, and relayed plaintext exists only in the server's memory for the duration of that call, never stored, cached, logged or audited.

#### Scenario: REST read of an encrypted task
- **WHEN** a script requests a task of an encrypted account with a bearer token
- **THEN** the response contains the ciphertext string in `title` and the plaintext `due`, and the documentation explains the format

#### Scenario: Export includes keys and ciphertext
- **WHEN** an encrypted user downloads the export
- **THEN** the document contains ciphertext content, plaintext scheduling fields and the wrapped key record, enough to restore and decrypt with the passphrase elsewhere

#### Scenario: Sharing refused
- **WHEN** an encrypted account attempts to share a project
- **THEN** the request is refused with a 409 `encryption_enabled` error explaining that sharing is not yet available for encrypted accounts

#### Scenario: Relayed read leaves nothing behind
- **WHEN** an assistant reads task titles through an opted-in device and the server's database, op log, logs and audit log are inspected afterwards
- **THEN** they contain only ciphertext for those titles and no key material

#### Scenario: Workspace membership refused
- **WHEN** an encrypted account adds a member to its workspace "Work", creates a group there or creates a workspace invite link
- **THEN** the request is refused with 409 `encryption_enabled` and the Workspaces settings page explains it before the user tries

#### Scenario: Partition still works
- **WHEN** an encrypted account creates "Work" and moves a project into it
- **THEN** the workspace exists with its plaintext name, the project's title stays ciphertext on the server, and the user's other devices show the project in Work after sync

### Requirement: Calendar feeds for encrypted accounts
For an encrypted account the task feed SHALL serve every event with the placeholder summary and no description, labels or project name, keeping dates, times, durations and recurrence, so a calendar app shows when the user is busy but never ciphertext. Calendar subscriptions SHALL work unchanged; their events are fetched and stored by the server in plaintext, and the Settings panel SHALL say so.

#### Scenario: Feed of an encrypted account
- **WHEN** an encrypted account's feed is fetched
- **THEN** each `VEVENT` carries `SUMMARY:Encrypted item`, no `DESCRIPTION`, and the task's `DTSTART`, `DTEND` and `RRULE`

#### Scenario: Encryption turned on later
- **WHEN** a user with a working feed enables encryption
- **THEN** the next fetch of the feed shows placeholders and the panel explains why

#### Scenario: Subscription unchanged
- **WHEN** an encrypted account subscribes to a calendar URL
- **THEN** the events are fetched, stored on the server and drawn in the grid next to the decrypted tasks, and the panel notes that external events are not encrypted

### Requirement: Encrypted projects cannot be published
An account with encryption on SHALL NOT create a public link for a project it has not shared (409 `encryption_enabled`), because the server holds only ciphertext for it. A public link of an unshared project whose creator enables encryption later SHALL answer 404 `link_invalid` from then on, so ciphertext never reaches a guest. Links on shared projects, which are plaintext, are unaffected. A single task of an encrypted account MAY be published as a task page (OpenSpec change `task-pages`), because its page is encrypted on the device with a share key that only the link carries and the server never receives: the server then stores and serves only ciphertext for it, and the account key is never shared.

#### Scenario: Creation refused
- **WHEN** an encrypted account creates a public link for an unshared project
- **THEN** the response is 409 `encryption_enabled` and no link exists

#### Scenario: Encryption enabled after publishing
- **WHEN** the owner of a published, unshared project enables encryption and a guest reloads the page
- **THEN** the response is 404 `link_invalid` and the page says the link no longer works

#### Scenario: Shared project
- **WHEN** an encrypted account that is an admin of a shared project creates a public link for it
- **THEN** the link works and serves the plaintext titles every member sees

#### Scenario: Task page of an encrypted task
- **WHEN** an encrypted account publishes a personal task as a task page
- **THEN** the page is created, the server holds only the snapshot ciphertext and a key wrapped with the account key, and a guest with the full link reads the task in their browser

### Requirement: Re-write job reads incrementally

The re-write job that runs when encryption is turned on or off SHALL read each batch from where the previous batch stopped, in primary-key order, so the rows it reads grow linearly with the size of the store. Progress and resumption are unchanged: an interrupted job resumes after the last re-written row, also after going offline, and the re-written values converge through the operation log as before.

#### Scenario: Turning encryption on with many tasks

- **WHEN** encryption is turned on with 2,000 tasks (ten batches)
- **THEN** each task is read a fixed few times during the job, not once per batch

#### Scenario: Interrupted job resumes

- **WHEN** the job stops after one batch and runs again
- **THEN** it continues after the last re-written row and every row is re-written exactly once

### Requirement: Encryption is turned off only on the device
A device on which the account encrypts SHALL turn encryption off only through an explicit action of its user. When the server answers that it has no key record, the device SHALL keep encrypting and its key, stop syncing (state Locked) and upload nothing, including the re-send after a server restore, until the user decides.

#### Scenario: Key record missing on refresh
- **WHEN** an unlocked device that encrypts asks for the key record and the server answers 404
- **THEN** encryption stays on, the device shows the record-missing screen, sync reads Locked and no operation is uploaded

#### Scenario: Server restored from a backup made before encryption
- **WHEN** the server is restored to a backup without a key record and the device sees the new log generation
- **THEN** the device does not re-send its data and uploads no plaintext content; after the user restores the key record, the re-send goes out as ciphertext

#### Scenario: Turning encryption off explicitly
- **WHEN** the user turns encryption off in Settings, or on the record-missing screen after another device turned it off
- **THEN** encryption is off on this device and content is uploaded in plaintext again

### Requirement: Record-missing choices
While the server has no key record, the device SHALL show a screen that offers to restore the key record from this device (a device without the key enters its passphrase first), to turn encryption off on this device, or to sign out. Restoring SHALL upload the cached record as a new record wrapping the same account key, so the passphrase and recovery key stay valid.

#### Scenario: Restoring the key record
- **WHEN** the user chooses to restore the key record on a device that holds the key
- **THEN** the server stores the device's copy of the record, sync resumes, and another device unlocks with the same passphrase

#### Scenario: Restoring without the key
- **WHEN** a device without the key enters its passphrase on the record-missing screen
- **THEN** the passphrase is checked against the device's copy of the record and, if correct, the record is restored and the device is unlocked

### Requirement: Bounded key derivation parameters
A device SHALL accept a key record only with an integer PBKDF2 iteration count from 600,000, the count devices write, to 10,000,000: the same range the server stores. The `ot` CLI SHALL apply the same range to a record it reads. A record outside that range SHALL NOT be used or cached; a device without the key SHALL stay locked and show an error that names the problem. Key records are server data, not ops, so offline behaviour and convergence are unaffected: a device that already holds the key keeps working offline.

#### Scenario: Iteration count out of range
- **WHEN** the server serves a key record with 599,999 or 10,000,001 iterations
- **THEN** unlocking fails with the out-of-range error, the device stays locked and nothing is synced

#### Scenario: A record the app wrote
- **WHEN** the server serves a key record with 600,000 iterations
- **THEN** the device derives the key with that count and unlocks with the right passphrase

#### Scenario: The CLI reads a weak record
- **WHEN** `ot` reads a key record with 100,000 iterations
- **THEN** it refuses the record with the out-of-range error and decrypts nothing

### Requirement: Link attachments follow the encryption mode
Turning encryption on SHALL move the account's personal link attachments to ciphertext, and turning it off SHALL move them back to plaintext. Since the server fixes a link's address at creation, each link SHALL be replaced in one batch by a copy in the new form while the old one moves to the Trash. This SHALL work offline, upload on the next sync and never replace a link twice; links in shared projects SHALL stay unchanged.

#### Scenario: Enable with an existing link
- **WHEN** a personal task has a link attachment and the user turns encryption on
- **THEN** after the next sync the server holds one live link for the task whose address and name are ciphertext, the plaintext link is in the Trash, and the device shows the same address and name

#### Scenario: Disable with an encrypted link
- **WHEN** the user turns encryption off on an account with an encrypted personal link
- **THEN** after the next sync the server holds one live link for the task whose address and name are plaintext

#### Scenario: Nothing left to migrate
- **WHEN** the migration has run and is started again
- **THEN** no link is replaced again

### Requirement: Issue connections for encrypted accounts
For an encrypted account, creating or enabling an issue connection (OpenSpec `issue-connections`) SHALL be refused with 409 `encryption_enabled`, because the server would write issue titles and bodies as plaintext operations on every poll. Enabling encryption SHALL stop the account's existing connections with reason `encrypted_account`, the response SHALL report it, and the encryption screen SHALL say so; tasks already created stay and are encrypted with the rest of the account's content.

#### Scenario: Enable encryption with connections
- **WHEN** a user with two enabled issue connections turns on encryption
- **THEN** both connections are stopped with reason `encrypted_account`, the encryption screen lists them, their tasks are re-written as ciphertext like every other task, and no poll happens afterwards

#### Scenario: Connection refused
- **WHEN** an encrypted account posts an issue connection
- **THEN** the response is a 409 `encryption_enabled` error and nothing is stored

### Requirement: Encrypted locations and places
For an encrypted account the device SHALL encrypt a task's `location` as one whole value (the object serialised, then encrypted into one ciphertext string), and a place's `name`, `address` and coordinate pair, before they leave the device; a place's `position`, `created_at` and `deleted_at` SHALL stay plaintext. The server SHALL accept the ciphertext string wherever it accepts the object and serve it unchanged. Address search and reverse search SHALL run from the unlocked device through the server's map proxy, so only the typed search text or the picked point reaches the provider, never a stored location. In shared projects locations SHALL stay plaintext like every other field.

#### Scenario: Location is one ciphertext
- **WHEN** an encrypted account sets a task's location to "Mum's, Via Roma 1, Torino" with coordinates
- **THEN** the `location` operation carries one ciphertext string, the server stores and serves it unchanged, and another unlocked device shows the name, address and map

#### Scenario: Place position hidden
- **WHEN** an encrypted account creates a place "Home" with a pin
- **THEN** the `name`, `address` and coordinate operations carry ciphertext and the place's `position` is plaintext

#### Scenario: Locked device
- **WHEN** a device of an encrypted account is locked and shows the Locations page
- **THEN** each place reads "Encrypted" with no map pin, and no request reaches a map route for it

#### Scenario: Offline on an encrypted account
- **WHEN** an unlocked device of an encrypted account sets a saved place as a task's location while offline
- **THEN** the location is encrypted and queued, syncs when the device reconnects, and converges like any other location

### Requirement: Rules for encrypted accounts
For an encrypted account the device SHALL encrypt a rule's `name` and the text of its `comment` action; a rule's `trigger`, `condition` and the other `actions` SHALL stay plaintext (ids, dates and enumerations only), so the server evaluates and applies rules for an encrypted account exactly as for any other. The server SHALL NOT write a comment for an encrypted account (it cannot produce a ciphertext body): the editor and the API SHALL refuse the `comment` action for an encrypted account, and the engine SHALL record a rule carrying one as "skipped: encrypted" for that action while applying the rest. A rule's in-app notification and its run log SHALL name tasks by id, resolved on the device.

#### Scenario: Rule works on ciphertext
- **WHEN** an encrypted account's rule "label waiting added → move to Waiting, priority 3" fires on a task whose title the server cannot read
- **THEN** the task is moved and re-prioritised like any other, the server having read only ids and numbers

#### Scenario: Comment action refused
- **WHEN** an encrypted account PATCHes a rule with `actions: {comment: {text: "noted"}}`
- **THEN** the response is 409 `encryption_enabled` naming the action and nothing is written

#### Scenario: Turning encryption on with such a rule
- **WHEN** a user turns encryption on while a rule with a comment action exists
- **THEN** the rule keeps running its other actions, the comment is skipped and logged, and the Rules page marks the action as unavailable

### Requirement: Reactions, note mentions and embedded images under encryption
For an encrypted account, a comment's reaction fields and a task's `note_mentions` id list SHALL stay plaintext (they name accounts and one of six reaction names, never text the user wrote), while mentions, tables, images and every other node inside `notes_doc` and a comment's body SHALL be inside the ciphertext as today. An embedded image SHALL be shown only after the device has decrypted the attachment's bytes; the server SHALL serve ciphertext only, and a locked device SHALL show "Encrypted image" in its place. The documented field split SHALL name reactions and note mentions among the plaintext fields.

#### Scenario: Reaction on an encrypted account's comment
- **WHEN** an encrypted account reacts to its own comment
- **THEN** the `reactions.<id>` operation carries the plaintext list `["heart"]` and the comment's `body` stays ciphertext

#### Scenario: Mention inside the ciphertext
- **WHEN** an encrypted account writes `@Me` in a personal note
- **THEN** `notes_doc` and `description` are ciphertext, `note_mentions` is the empty plaintext list (personal task), and the server learns nothing of the mention

#### Scenario: Embedded image on a locked device
- **WHEN** a locked device of an encrypted account opens a note that embeds a photo
- **THEN** the note shows "Encrypted image" where the photo belongs and no plaintext is requested or shown

### Requirement: Calendar sync for encrypted accounts
For an account with end-to-end encryption, calendar sync SHALL write events titled with the neutral placeholder "Encrypted item" and without notes, and SHALL never apply a title changed in the calendar; dates, times and lengths SHALL sync both ways as for other accounts. The Calendar sync panel SHALL say so.

#### Scenario: Encrypted task written
- **WHEN** an encrypted account's task is due tomorrow at 09:00
- **THEN** the event in the calendar is titled "Encrypted item" and has no description

#### Scenario: Title changed in the calendar
- **WHEN** the user renames that event in their calendar app
- **THEN** the task's title is unchanged, and moving the event still moves the task

### Requirement: Routines with content on encrypted accounts
For an encrypted account the server SHALL never decrypt, read or produce a routine's text: a routine whose steps read or write user-written text, or call AI, SHALL run on one of the user's opted-in devices (`routines` "Routines run on devices for encrypted accounts"), whose writes reach the server as ciphertext operations through the operation log and converge like any device's edits; a proposal's body SHALL be a ciphertext envelope; run records SHALL hold ids, counts and statuses only. Steps that would need plaintext on the server (email, a webhook with text) SHALL be unavailable. Routines without such steps SHALL run on the server reading only ids, dates, numbers and enumerations.

#### Scenario: Proposal on an encrypted account
- **WHEN** an encrypted account's AI routine ends in a proposal on the laptop
- **THEN** the server stores one ciphertext envelope for it, and the phone decrypts and shows the proposal for review

#### Scenario: Offline device
- **WHEN** the device that ran a routine goes offline before its commit reached the server
- **THEN** nothing of the run is written, and the run is recorded missed after 24 hours if no device completes it

### Requirement: Encrypted objectives
For an encrypted account the device SHALL encrypt an objective's `title` (OpenSpec `plan-objectives`) before it leaves the device, and SHALL keep its `period`, `position`, `done_at`, `created_at` and `deleted_at` plaintext. Enabling encryption SHALL re-write existing objective titles with the other content fields. REST and the export SHALL return ciphertext titles. The MCP read SHALL return a title only through a device the user opted in to answer AI connectors, and otherwise `title: null` with `encrypted: true`. The documented field split SHALL list objectives.

#### Scenario: Title is ciphertext
- **WHEN** an encrypted account adds the weekly objective "Finish the grant"
- **THEN** the operation sent to the server carries ciphertext for `title` and the plaintext period `2026-W44`

#### Scenario: Enabling encryption later
- **WHEN** an account with three objectives enables encryption
- **THEN** the re-write job replaces the three titles with ciphertext, and the user's other devices show them decrypted

#### Scenario: Assistant without a relay device
- **WHEN** an assistant calls `list_objectives` for an encrypted account with no opted-in device online
- **THEN** each result carries the period and done state, `title: null` and `encrypted: true`

### Requirement: Re-write job covers every content kind
The re-write job that runs when encryption is turned on or off SHALL re-write the content fields of every entity kind that has content fields in the operation schema, including notes, time entries, routines, calendar frames and slots, saved locations, objectives and the review record, not only tasks, projects, labels, sections, saved views, custom fields, comments and attachments. A kind added to the schema with content fields SHALL fail the client's tests until the job covers it. A note SHALL be personal only when its project is, and a time entry only when its task is, both at upload and in the job; the job SHALL NOT re-write a time entry or comment of another person. The job works offline on local rows and uploads through the operation log; its values converge by per-field last-writer-wins.

#### Scenario: Enable with existing notes, time entries and places
- **WHEN** a user with a standalone note, a time entry note, a saved location, a routine, a frame, a slot and a line for tomorrow turns encryption on
- **THEN** after the next sync the server's current value of each of their content fields is ciphertext, and the device still shows the plaintext

#### Scenario: Disable
- **WHEN** the same user turns encryption off
- **THEN** after the next sync the server's current value of each of those fields is plaintext again

#### Scenario: Shared project
- **WHEN** an encrypted account has a note and a time entry in a project shared with other accounts
- **THEN** neither is encrypted, at upload or by the job, and the members read them

#### Scenario: New content kind
- **WHEN** a developer adds an entity with a content field to the schema without adding it to the job
- **THEN** the client's unit tests fail and name the missing kind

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

### Requirement: Encrypted priority names
For an encrypted account the device SHALL encrypt the four priority names of its preferences like other user-written text, while every task's `priority` stays plaintext. Turning encryption on SHALL re-write existing names as ciphertext, and purging history SHALL remove superseded plaintext names. A locked device SHALL show the default names until it is unlocked.

#### Scenario: Name is ciphertext, priority is not
- **WHEN** an encrypted account names level 1 "Must" and sets a task to priority 1
- **THEN** the `priority_name_1` operation carries a ciphertext string and the task's `priority` operation the plaintext number 1

#### Scenario: Turning encryption on
- **WHEN** an account with the level name "Must" turns encryption on and the re-write job finishes
- **THEN** the stored name is ciphertext and the plaintext value is gone from the history after the purge

#### Scenario: Locked device
- **WHEN** a device of an encrypted account is locked
- **THEN** priorities read "Priority 1" to "Priority 3" and "No priority" and show the real names after unlocking

### Requirement: Readable copy without plaintext on the server
An unlocked device SHALL be able to make a readable copy of the account's content (OpenSpec `readable-export`) without the server receiving plaintext: the device SHALL only read what the server already serves, add no route that returns plaintext, upload nothing and write no operation while it builds the file. Content SHALL come from the device's local data, decrypted and checked against its stamp when it arrived, never from a reader that only checks authenticity. The server's own export SHALL stay ciphertext with the wrapped key record. Importing a readable copy (an OpenTodo JSON export) into an encrypted account SHALL send the server only its structure; the device SHALL write the content from the file itself through its normal write path (`data-import`, "Own export with content written on the device"), so no plaintext content reaches the server and no device seals text the server chose. Other formats, and the ZIP export, SHALL be documented as still sending their text to the server in plaintext before a device encrypts it again.

#### Scenario: The server receives nothing readable
- **WHEN** an unlocked device builds the readable JSON and both CSV files of an encrypted account
- **THEN** its only request is `GET /api/v1/export`, no request carries a body, and the outbox holds no new operation

#### Scenario: Server export unchanged
- **WHEN** the same account downloads the export from the server afterwards
- **THEN** it still holds ciphertext content and the wrapped key record

#### Scenario: Re-importing a readable copy
- **WHEN** an unlocked device of an encrypted account imports its readable JSON
- **THEN** the server receives and stores no plaintext content, and the content arrives as ciphertext written by that device

#### Scenario: Reading about re-import
- **WHEN** a person reads the end-to-end encryption page's section on exports
- **THEN** it says that a readable JSON is imported with its text encrypted on the device, and that other formats still send their text to the server in plaintext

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

### Requirement: Encrypted priority names per workspace
For an encrypted account the device SHALL encrypt the per-workspace priority names of its preferences like the general names. A locked device SHALL show the default names until it is unlocked.

#### Scenario: Ciphertext
- **WHEN** an encrypted account names level 1 "Paid" in Orders
- **THEN** the `workspace_priority_names` operation carries a ciphertext string

#### Scenario: Locked
- **WHEN** an encrypted account's device is locked
- **THEN** priorities read "Priority 1" to "Priority 3" and "No priority" in every workspace

### Requirement: Encrypted name of the own energy level
For an encrypted account the device SHALL encrypt the name of the own energy level (`user_prefs.energy_own`) like the priority names, while every task's `energy` stays plaintext. A locked device SHALL show "Minimal" until it is unlocked.

#### Scenario: Ciphertext
- **WHEN** an encrypted account names the level "Plague" and sets a task to it
- **THEN** the `energy_own` operation carries a ciphertext string and the task's `energy` operation the plaintext `minimal`

#### Scenario: Locked
- **WHEN** an encrypted account's device is locked
- **THEN** the level reads "Minimal" and its name cannot be edited

### Requirement: Ciphertext is bound to its operation's timestamp
Every writer of version 2 ciphertext SHALL seal with the timestamp of the operation that will carry the value. Writers that upload operations (the web app, the Obsidian plugin, `ot vault`) SHALL seal at upload with the operation's timestamp, and SHALL seal again when an operation is stamped again. When the server writes a client-made version 2 envelope as an operation (REST, MCP tools, the device relay, import), that operation SHALL take the envelope's stamp as its timestamp. The server SHALL refuse such a write when the stamp would not win over the field's current operation (409 `stale_ciphertext` with `currentTs`) or is more than five minutes ahead of its clock (400 `clock_skew`). The authentication and authorization of each write path SHALL stay as they are. Offline, writers seal when the operation is uploaded, so queued edits are unaffected; convergence stays last-writer-wins on the timestamp, which is now the stamp.

#### Scenario: Offline edit uploaded later
- **WHEN** an unlocked device edits a title offline and syncs an hour later
- **THEN** the uploaded title is a version 2 envelope whose stamp is the operation's timestamp, and every other device decrypts it and applies it by last-writer-wins

#### Scenario: A stale stamp through MCP
- **WHEN** `ot mcp --decrypt` writes a task title sealed with a stamp older than the title's current operation
- **THEN** the server answers 409 `stale_ciphertext` with `currentTs`, and `ot` seals the title again with a later stamp and the retry is applied

#### Scenario: Unauthenticated write of ciphertext
- **WHEN** a REST request without a session or token writes a version 2 title
- **THEN** the server answers 401 as for any write and stores nothing

#### Scenario: Relay encryption
- **WHEN** the server asks an opted-in device to encrypt a title for an assistant's write
- **THEN** the device seals it with its own clock as the stamp, and the server stores the operation with that stamp as its timestamp

#### Scenario: Undo of a routine run that changed encrypted text
- **WHEN** a user undoes a routine run that changed an encrypted task title on an encrypted account
- **THEN** the title is not put back, the undo lists it under not undoable, and the run's other changes are undone

### Requirement: Devices refuse an older ciphertext
Before applying incoming operations, a device SHALL refuse a version 2 value whose stamp differs from its operation's timestamp, and, from the release in which writers write version 2, a version 1 value that would win over a field the device holds as version 2, or over any value it holds once its re-seal of existing values has finished. A refused operation SHALL NOT be applied: the field keeps its value and clock, sync continues, nothing is re-written automatically, and the device records the refusal locally (at most 200 entries) and shows in Settings → Encryption how many items it kept, with their list. Operations that lose last-writer-wins SHALL be ignored as before. A device that never held the field SHALL accept the winning authentic value. Offline, nothing is checked until the operations arrive; two devices that refuse the same operation keep the same value, and the next edit of the field converges every device again.

#### Scenario: Replay under a new timestamp
- **WHEN** the server serves last month's title ciphertext of a task inside an operation with today's timestamp
- **THEN** the device keeps the title it shows, records the refusal, and Settings → Encryption reads "The server sent older versions of 1 item. This device kept its own."

#### Scenario: Replay with the original timestamp
- **WHEN** the server serves an older version 2 title with its original timestamp to a device that holds a newer title
- **THEN** last-writer-wins keeps the newer title and nothing is recorded

#### Scenario: Downgrade to version 1
- **WHEN** the server serves a version 1 ciphertext of a title the device holds as version 2, in an operation that would win
- **THEN** the device keeps its title and records the refusal

#### Scenario: A new device
- **WHEN** a device unlocks for the first time and pulls the account
- **THEN** it applies every winning authentic value, of either version, and records nothing

#### Scenario: Revision history
- **WHEN** the history page shows a change whose version 2 value carries a stamp other than the change's timestamp
- **THEN** that value reads "[Cannot decrypt]"

### Requirement: Existing ciphertext is re-sealed with a stamp
After the release in which writers write version 2, the next unlocked device that completes a sync SHALL re-seal every content value of the personal scope that the server holds as version 1, through ordinary operations of the re-write job, resumable after a reload and skipping values already in version 2 and mergeable note documents, where an older update served again changes nothing. Two devices doing it at once SHALL produce ciphertexts of the same plaintext, of which one wins. Once its re-seal finished, a device SHALL refuse a version 1 value that would win over any field it holds. From that release the server SHALL refuse new version 1 values for an encrypted account (409 `ciphertext_outdated`; a sync push gets the operation back refused with that reason), so that an older app, `ot` or plugin names the update instead of writing values devices refuse; an import SHALL write a version 1 value only to a field that never had a value (a cleared one counts as having one). Values of version 1 SHALL stay readable. Offline, the re-seal waits for a complete sync, as the catch-up does.

#### Scenario: Re-seal after the update
- **WHEN** an unlocked device of an account with 500 encrypted tasks updates to the writer release and syncs
- **THEN** it re-seals their content as version 2 with progress in Settings, and a second device that syncs afterwards writes nothing again

#### Scenario: An older ot writes version 1
- **WHEN** an `ot` older than the reader release writes a version 1 title for an encrypted account after the writer release
- **THEN** the server answers 409 `ciphertext_outdated` and `ot` shows that it needs an update

#### Scenario: An older app meets version 2
- **WHEN** an app, `ot` or Obsidian plugin older than the reader release receives a version 2 title
- **THEN** it shows the title as undecryptable and never writes the placeholder back

### Requirement: Devices notice an older key record
A device SHALL remember the newest key record it adopted (its creation time and version), across turning encryption off and until sign-out. When the server serves a record with an earlier creation time, or with the same creation time and a lower version, the device SHALL keep using its cached record, SHALL NOT stop sync, the re-send after a server restore or any account action, and SHALL say so in Settings → Encryption with an action that uploads its own record as the next version. A passphrase change or reset while an older record is served SHALL replace that record. A record returned by the device's own upload SHALL always be adopted. Every device SHALL seal each key record it uploads with a MAC under the account key over the record's version, derivation parameters, wraps and a counter that every upload under that key raises. A device that holds the key SHALL check the seal of a served record that differs from its cached one and SHALL treat a valid seal with a lower counter than the record it adopted as an older record. From the writer release, once it has seen a seal under its key, a changed record without a valid seal that turns out to wrap its key SHALL be treated as an older record too. `ot encryption unlock` SHALL make the same check after unwrapping. Offline, the cached record is used as before.

#### Scenario: Passphrase change rolled back
- **WHEN** the passphrase was changed (record version 2) and the server later serves the version 1 record again
- **THEN** the device keeps the version 2 record, the old passphrase does not unlock it, sync goes on, and Settings offers "Upload this device's key record"

#### Scenario: Server restored from an older backup
- **WHEN** the server is restored from a backup made before the last passphrase change
- **THEN** the device warns about the older record and still re-sends its data, encrypted, to the restored server

#### Scenario: Uploading this device's record
- **WHEN** the user chooses "Upload this device's key record" and confirms that it replaces the server's record
- **THEN** the server stores this device's record as the next version, the warning goes, this device stays unlocked, and other devices adopt it on their next refresh without locking

#### Scenario: Uploading over an earlier enablement's record
- **WHEN** the server served the record of an earlier time encryption was on and the user uploads this device's record
- **THEN** the server gives it a fresh creation time, this device and the other devices of the current account key stay unlocked, and a device of another account key locks as before

#### Scenario: Older record relabelled
- **WHEN** the passphrase was changed (record version 2) and the server serves the version 1 record again under version 3
- **THEN** a device that holds the key finds that the seal does not match, keeps the version 2 record and shows the same warning, from the writer release also when the seal was removed

#### Scenario: Restore after the server lost the record
- **WHEN** the server lost the key record and the user restores it from this device
- **THEN** the device adopts the new record the server returns and other devices adopt it on their next refresh, its seal's counter higher than before although its version is 1
