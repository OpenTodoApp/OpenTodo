## MODIFIED Requirements

### Requirement: Document size limits
A `notes_doc` value SHALL be accepted up to 256 KB encoded; larger values SHALL be rejected as invalid. Its `description` projection, an ordinary value, SHALL be accepted up to 64 KB measured as the UTF-8 bytes of its JSON string, on the server and on every device alike, so text in any script reaches the limit at the same point everywhere. The editor SHALL warn the user before either limit is reached and SHALL refuse further input at the limit rather than producing an operation the server will reject. Offline edits SHALL be subject to the same limits so a pending outbox can never be refused for size. The document SHALL always travel and the projection only when it fits: when a device publishes on its own (merging a received document, re-projecting a note, folding an append) and the projection would be over the limit, it SHALL publish the merged document without a projection when the merge added to it, and nothing otherwise, so every device's insertions still reach every device, a note that already holds such a document stops producing refused operations on every device, offline and online alike, and the server's projection stays the last one accepted. A projection fits when it is within the cap that applies to the account: on an account with end-to-end encryption also the plaintext cap of an encrypted value (48,000 bytes), and a document its encrypted cap, for every automatic write alike. Applying received operations SHALL NOT fail because a merged note cannot be published: such a note keeps the newer document, the other device's edit not merged into it, and the other notes of the batch are still published. A local edit whose projection does not fit SHALL be saved and published as its document alone when it does not make the note longer; only an edit that makes the note longer past the limit is refused.

#### Scenario: Oversized document rejected
- **WHEN** a sync batch carries a `notes_doc` larger than 256 KB
- **THEN** the response is 400 with code `invalid_op` and nothing from the batch is stored

#### Scenario: Editor approaches the limit
- **WHEN** a note grows past 90% of the limit
- **THEN** the editor shows a size warning, and at the limit further insertions are refused

#### Scenario: Non-Latin note at the projection limit
- **WHEN** a note holds 30,000 Cyrillic letters (60 KB in UTF-8) and the user pastes 5,000 more
- **THEN** the edit is refused with the "too large to save" message and no operation is queued

#### Scenario: Two offline edits whose merge is over the projection limit
- **WHEN** a shared note holds 25,000 Cyrillic letters, two devices each add 4,000 more offline (each edit fits alone), and both sync
- **THEN** nothing is refused, both devices show both additions, and the devices stop sending

#### Scenario: A note already over the projection limit
- **WHEN** the server holds a note whose document projects to more than 64 KB beside an older, shorter projection, and two devices sync
- **THEN** neither device sends the note's pair, nothing is refused, and each device keeps the full document

#### Scenario: An encrypted note near the size limit syncs its document
- **WHEN** an account with end-to-end encryption holds a note of 30,000 bytes, two devices each add 12,000 bytes offline, and both sync
- **THEN** nothing is refused, both devices keep syncing, and each device's document holds both additions, its projection not sent while it is over 48,000 bytes

#### Scenario: Shortening a long note is saved
- **WHEN** a note's projection is over 64 KB and the user deletes a paragraph, leaving it still over the limit, then closes the note
- **THEN** the deletion is saved and sent as the document alone, and typing more text into that note is refused with the "too large to save" message

### Requirement: Plain-text replacement checks the version
A read of a task, project or note through the REST API SHALL return `body_version`, the greatest clock among its `description`, `notes_doc` and `appends` keys. A `PATCH` that writes `description` with `If-Match` SHALL be refused with 409 `body_changed`, carrying the current version and writing nothing, when the stored version differs, checked in the same transaction as the write. A `PATCH` without `If-Match` SHALL behave as before. A write of `description` without `notes_doc` through the REST API or MCP SHALL be refused with 409 `note_ahead` (MCP: tool error `note_ahead`), writing nothing, while the stored `notes_doc` is newer than the stored `description` (the document travelled without its projection), whether or not it carries `If-Match`; the error SHALL say to edit the note in the app or to append. Appends, writes that carry `notes_doc` and devices' sync are not affected. An accepted replacement SHALL become the document by the fold-back rule, on whichever device next opens the note, offline included, and all devices converge through the merge rules.

#### Scenario: Version matches
- **WHEN** the CLI reads a note and patches its `description` with `If-Match` set to the version it read, and nothing changed meanwhile
- **THEN** the write is accepted and the next device that opens the note shows the new text as formatted content

#### Scenario: Version is stale
- **WHEN** a device saved an edit to the note after the CLI read it and the CLI then patches with the old version
- **THEN** the response is 409 `body_changed` and the device's edit stays

#### Scenario: Unauthenticated patch
- **WHEN** a request without credentials patches a note's `description` with `If-Match`
- **THEN** the response is 401 `unauthorized` and nothing is written

#### Scenario: A note replacement refuses when the document has newer text
- **WHEN** a note's document was published without its projection and the CLI reads the note and patches its `description` with the version it read
- **THEN** the response is 409 `note_ahead`, nothing is written, and an append to the same note is still accepted
