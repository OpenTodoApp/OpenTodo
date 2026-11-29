# Design

## Context

- Import runs on the server (`internal/importer`). An own export keeps its ids (`plan_own.go`): a row's entity id is its source id. Each written item is recorded in `import_items(job_id, source_id, entity, entity_id, action)`; undo tombstones the `created` ones.
- For an encrypted account the device seals content at one point, `prepareOutgoing`, just before upload, with the op's timestamp (`sealText`, v2 once `WRITE_V2`). It seals only ops of the personal scope, deciding the scope from the local rows' `project_id` and `task_id`.
- `readable-export` D5 set the constraints: a value is sealed only by that path, never by the relay or an authenticity-only reader, and nothing produces a fresh value for text the server chose. It recommended option 2, which the owner chose.
- Content fields: the generated `OP_CONTENT_FIELDS` plus the `fields.` and `appends.` prefixes (`isContentField`; Go `e2ee.IsContentField`). Field kinds per entity: the generated `OP_DEFAULTS`.
- Some content cannot be written after creation: an attachment's `name` may change, but `mime` and `url` are fixed (`attachmentImmutable`); a comment's `guest_name` may only be repeated on a stored comment (`guestFieldsOK`). A routine's step text lives in `steps`, `actions` and `condition`, which no device seals today (the `routines` spec asks for it; no code does it yet), so writing them from the device would upload plaintext.

## Goals / Non-Goals

**Goals:** importing a readable JSON into an encrypted account uploads no plaintext content; the content arrives sealed by the device from the person's own file; undo covers both phases; an interrupted content phase resumes or says what is missing; plain accounts and other formats unchanged.

**Non-Goals:** foreign formats and the own ZIP on encrypted accounts; routines and attachments in this import; resuming on another device; sealing routine step text.

## Decisions

### D1. The device splits the file; the server gets the structure

`splitOwnExport(doc)` (web, `importContent.ts`) returns the structure to upload, the content values to keep, and the counts of rows left out. It is an allow-list, so a field it does not know never leaves:

- top-level keys: `format`, `version`, `exportedAt`, `userId`, `workspaces`, `template` and the collections the importer reads; everything else is dropped (`encryption` too);
- per row of kind K: `id`, and every key of `OP_DEFAULTS[K]` that is not a content field, plus the export's folded `reactions` on comments (ids only). A content field's value is kept in the upload only when it is null, empty or an envelope, whatever its shape: coordinates made only of numbers (`place.geo`, a task's `location`) are content, as `contentToString` encrypts them. Only `fields.<id>` may also keep a number or a checkbox. Everything else goes into the content list as `{entity, id, field, value}` and out of the upload. A `fields` that is not an object or an `appends` that is not a list is dropped whole; an append goes up only as `{id, text}` with an envelope; a `template` keeps only `day`;
- rows of routines and attachments, and comments with a `guest_name` or `page_id`, are left out whole and counted.

Rejected: a deny-list of content fields only. A new annotation in the export that carries text would then leave in plaintext; with the allow-list it is dropped and the server reports it as an unknown field at worst.

### D2. `content: "device"` on the server

A new option `content` (`""` or `"device"`). With `device`:

- the parsed format must be `opentodo` (400 `invalid_input` otherwise);
- before planning, every row drops each content value that is not null, empty or an envelope (by `e2ee.IsContentField`; numbers and booleans in `fields.<id>` stay), and every row title is cleared, so a client bug can never put text into an op, a preview row, a job error or a log line;
- routines, attachments and guest replies are skipped with reasons (`ReasonDeviceRoutine`, `ReasonDeviceAttachment`, `ReasonDeviceGuest`);
- under `existing: "overwrite"` an existing row whose uploaded fields are unchanged is still an `updated` change with no fields: the server cannot compare content it does not have, so it lets the device decide (D4). Its `import_items` row records `updated`, which undo ignores as before.

The option is stored in the job's `options` like the others, so a device knows the job has a content phase.

### D3. The job's items

`GET /api/v1/import/jobs/{id}/items` → `{items: [{sourceId, entity, entityId, action}]}`, from `import_items`, for the job's owner (`signedIn`, 404 for another account). A separate route rather than a field on the job: the Import screen polls the job every 800 ms and the list can hold 50,000 rows. Ids and kinds only.

### D4. The device writes the content

`writeImportContent(pending)` runs when the job is no longer running:

1. Read the job. `undone`: discard the pending values. `running`: wait.
2. Read the items. An item qualifies when its entity is the value's entity, its entity id equals its source id, which is the id the file names (own exports keep ids), and either its action is `created`, or its action is `updated` and this device itself sent `existing: "overwrite"` (kept in its pending record; the job's reported options are not trusted). For a `created` item a field is written only while the device's value is still null or empty (an append: while the note is empty), so a replayed list or a leftover record never overwrites a later edit. The server's list can only narrow what is written, never point the file's text at another entity. Values of items that do not qualify are counted as not imported.
3. Values of an item whose row the device does not hold yet wait for sync (the screen syncs and retries with back-off from 1.5 s to 30 s). Every item's row must be in the person's own scope (no membership for its project, or its task's): an honest server can't create one in a shared project while encryption is on, because sharing is refused with 409, so a membership there may be the server luring the text into plaintext, also for the file's own project and for an overwrite. Anything else is counted and not written; content for a shared project goes in through its usual plaintext paths, not this import. The ops this phase queues carry a local mark in the outbox (`seal`, never sent, no index or format change): `prepareOutgoing` checks the scope again at upload and drops a marked content op whose target is no longer personal, so a membership that arrives between the write and the upload gets nothing. `prepareOutgoing` then seals it as usual.
4. For an `updated` item, values equal to the local value are skipped.
5. Writes go through `mutateMany` in chunks of 200 changes. A chunk that throws (the 48,000-byte limit) is retried change by change and a change that still throws is counted. The pending record shrinks after each chunk.

The job id in the start request's answer is trusted like the item list: the worst a lying server gets is the device filling empty fields, in the person's own scope, on rows whose ids come from the file, with the file's own text.

Every written value came from the file; `prepareOutgoing` seals it with the op's timestamp. No relay, no `normalizeOnSight` of server text: the server never held this text, so encrypt-on-sight has nothing to act on.

Rejected: sealing on the device and uploading ciphertext with the structure. Ciphertext must be bound to its op's timestamp (v2) and the server issues the import's timestamps, so the device would seal for a time it does not know, or the server would need to accept device-chosen import timestamps: a sync rule change.

### D5. Pending values and resume

The pending record (`{jobId, values, left}`) is kept in the device's `meta` table under `importContent`, keyed by a random client token, new for every start attempt: the values are saved under it before `POST /api/v1/import` is sent, the request carries it as `options.clientToken` (stored with the job), and the record takes the job id when the request answers. After a reload, or a retry after a lost answer, each attempt's record takes the job that carries its own token and no other, so a job that was created is still written; one whose job never appears is dropped after a day. A refused attempt drops only its own record. The record map is changed in one IndexedDB transaction, and one screen or tab writes a job at a time (a Web Lock per job, and a per-page guard). The local database already holds plaintext (design D4 of `e2ee`: the device is the trust boundary), and sign-out clears it. The Import screen resumes every pending record on open and while it is open, and shows one status line: "Writing the text of your import on this device…", then the result ("Text written", or how many values were not written). On another device nothing is pending: the person imports the file again there with **Overwrite changed fields**, which reports every existing item as updated (D2) so the device writes what differs.

### D6. Undo

Undo stays a server job. It tombstones what the job created, and the content the device wrote lives on those rows, so it goes to the Trash with them. The device checks the job before each chunk and discards pending values once the job is `undone`; a value written in the same instant as an undo lands on a tombstoned row and stays in the Trash. Items the job only updated keep their structure and content, as undo does today.

### D7. The Import screen

No new control. On an encrypted account with an own JSON export, the preview's titles come from the device's copy of the file (the server's rows carry none), and the preview's notes say how many routines, attachments and guest replies are left out. Interface budget: one status line while the content phase runs; no chrome above a list, no task property, no sidebar destination, no scroll region, no shortcut.

## Data model impact

None in the op log: no op field, `TestGeneratedOpSchema` unchanged. Two additive import options (`options.content`, `options.clientToken`), one additive route. No table change.

## Size and performance

No dependency, no image size change. The content values are held once in memory and once in `meta` until written; a 10,000-task file is a few megabytes. Writing them is one `mutateMany` per 200 changes.

## Risks / Trade-offs

- [A future export annotation carrying text] → the allow-list drops it (D1) and the server drops content values anyway (D2).
- [The server lies in the item list] → it can only make the device write less (D4 step 2), never redirect text; it can already delete or hide rows.
- [Routines and attachments are not imported] → counted and named in the preview; the person recreates them; a later change can seal step text and create attachments on the device.
- [The content phase needs the starting device] → documented; the overwrite re-import is the fallback (D5).
- [Content written to a shared project is plaintext] → as for every shared project; the import cannot create a shared project, so it only happens for a shared target project or an existing shared project id.
