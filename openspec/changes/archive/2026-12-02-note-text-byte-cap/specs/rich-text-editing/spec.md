## MODIFIED Requirements

### Requirement: Document size limits
A `notes_doc` value SHALL be accepted up to 256 KB encoded; larger values SHALL be rejected as invalid. Its `description` projection, an ordinary value, SHALL be accepted up to 64 KB measured as the UTF-8 bytes of its JSON string, on the server and on every device alike, so text in any script reaches the limit at the same point everywhere. The editor SHALL warn the user before either limit is reached and SHALL refuse further input at the limit rather than producing an operation the server will reject. Offline edits SHALL be subject to the same limits so a pending outbox can never be refused for size. The document SHALL always travel and the projection only when it fits: when a device publishes on its own (merging a received document, re-projecting a note, folding an append) and the projection would be over the limit, it SHALL publish the merged document without a projection when the merge added to it, and nothing otherwise, so every device's insertions still reach every device, a note that already holds such a document stops producing refused operations on every device, offline and online alike, and the server's projection stays the last one accepted.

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

### Requirement: Appended text merges into the document
Tasks and notes SHALL carry an additive field family `appends.<id>` whose non-empty values are Markdown text waiting to be added at the end of the note. A plain-text writer that only adds text (the CLI, MCP, the append routes) SHALL write one new key and SHALL NOT write `description` or `notes_doc`, so no existing text is replaced. Every device that holds the note SHALL, when it applies such a value and before any local write of the note, insert the text parsed as Markdown at the end of the visible body as a document insertion whose every block carries the append's id, and publish the document and projection with that key set to `""` in the same batch. A device SHALL NOT fold an append whose block is already in its merged document, and when a merge holds more than one block with the same append id, every device SHALL keep only the copy whose first block has the smallest document item id and delete the blocks of the others, so all devices converge on one copy. Until a device folds it, the REST API, the export, MCP and the CLI SHALL show the note as its projection followed by its pending appends in clock order. The server SHALL accept a non-empty value only for a key that has none yet, `""` from anyone who may write the entity, at most 100 pending appends per entity, and a projection plus pending appends of at most 64 KB counted in UTF-8 bytes. A fold that would make the document or its projection exceed its size limit SHALL NOT be done and the append stays pending. Offline devices fold appends they receive when they sync; an append made in the web app itself is a direct document edit. Clients that do not know the family SHALL ignore it.

#### Scenario: Append while a phone edits offline
- **WHEN** a script appends "- ship Friday" to a note while a phone, offline, adds a paragraph in the middle of the same note, and the phone syncs later
- **THEN** every device shows the phone's paragraph and "ship Friday" at the end, once

#### Scenario: Two devices fold at once
- **WHEN** two online devices both receive the same append and fold it before seeing each other's document
- **THEN** after they sync every device shows the appended text exactly once

#### Scenario: Readable before any device folds
- **WHEN** a script appends text to a task's note and no device has synced since
- **THEN** `GET /api/v1/tasks/{id}` and MCP `get_note` show the note's text followed by the appended text

#### Scenario: An append is written once
- **WHEN** a client sends a second non-empty value for an append id that already has one
- **THEN** the op is refused and the stored append is unchanged

#### Scenario: An append that would not fit
- **WHEN** a note's projection is 60 KB of non-Latin text and a script appends 10 KB more
- **THEN** the server refuses the append as too large and the note is unchanged
