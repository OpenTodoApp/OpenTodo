# Design

## Context

- The export (`GET /api/v1/export`, `internal/httpapi/export.go`) streams every collection the account can see, each row annotated like a REST read (`annotateProjects`: custom field values folded into `fields`, pending appends as an `appends` array, `origin` and `energy` always present, comments with folded reactions), plus `workspaces`, `userId` and the wrapped key record under `encryption`. For an encrypted account its content fields are envelopes (`enc:v1:` or `enc:v2:`).
- An unlocked device holds every entity of the account in IndexedDB, decrypted by `decryptIncoming` before it was applied. That step refuses an older version of a value (`e2ee-rollback` D4) and marks one that does not authenticate in `_e2ee.raw` with the `[Cannot decrypt]` placeholder as its value.
- The content fields are one generated list (`OP_CONTENT_FIELDS`, plus the `fields.` and `appends.` prefixes, `isContentField`).
- Import runs only on the server (`internal/importer`). For an encrypted account it writes plaintext ops; an unlocked device then re-writes each winning plaintext value (`normalizeOnSight`, "encrypt-on-sight"), which `prepareOutgoing` seals at upload.

## Goals / Non-Goals

**Goals:** a readable file in the own-format shape, built on the device; CSV for tasks and notes; nothing readable reaches the server; a warning before any unencrypted file of an encrypted account.

**Non-Goals:** a safe re-import into an encrypted account (Deferred below); decrypted attachment files; a readable export while locked or offline.

## Decisions

### D1. The server's export as the skeleton, local plaintext as the content

The device fetches the export document the server already serves and, row by row, replaces each content value that is an envelope with the value of the same entity, id and field in its local table: top-level content fields, each key of a task's `fields` object (`fields.<id>`) and each entry of an `appends` array (`appends.<id>`). Object-valued content (`task.origin`, `task.location`, `place.geo`) is ciphertext as a string on the wire and an object locally; the local object goes in. `encryption` becomes null.

Why: the file then has exactly the shape the importer reads, including every server-side annotation, without a second implementation of `annotateProjects` in TypeScript that would drift. The request is the one the existing **Download export** button makes.

Rejected:
- **Build the whole file from IndexedDB.** Works offline, but the representation differs (fields not folded, appends as a map, reactions per account, no `workspaces` members, no `userId`), and every server-side change to the export would need a twin. Offline readable export is not worth that drift.
- **Decrypt the server's envelopes directly.** It would read through an authenticity-only path: the server could serve an older ciphertext for a field and the file would carry it. The local value passed the stamp check and last-writer-wins when it arrived.
- **A new route that returns the export with content stripped, or the device uploading the plaintext for the server to assemble.** Either adds a surface; the second sends plaintext to the server.

### D2. What is left out

Every content value comes from the device, whatever the skeleton holds: an envelope or plaintext. The server's plaintext is never trusted, so a server cannot put text of its own into the file, also for a row whose skeleton holds no envelope at all. A local value counts as readable when the local row exists, `_e2ee.raw` has no entry for the field, and the value is not the placeholder. Otherwise the field (or the `fields` key, or the append entry) is removed and counted, unless the skeleton's value carries no text (null, empty, a number, an empty list). A routine's `steps`, `actions` and `condition` (whole values whose text literals are not content fields) come from the device's row when it holds the routine. A value the device holds only as undecryptable is always left out and counted, even behind an empty server value. Then the whole document is walked and any string still matching the envelope pattern (a literal of a routine the device doesn't hold) is removed and counted; the step keeps an empty literal. On an account without encryption none of this replacing happens: the files carry what the server serves, minus any stray ciphertext. Only rows with an op waiting in the outbox count as unsynced, so a stale row the export never includes (a shared project the person left) does not ask to sync forever. Workspace and theme names are plaintext by design and come from the server. Rows the device holds of the main kinds that the skeleton lacks are counted too, and the page asks to sync first. The count is shown after the download in one line. No value is ever left as an envelope, so a reader never mistakes ciphertext for text.

### D3. CSV, hand-written

No dependency. Fields are quoted when they hold `,`, `"`, CR or LF, quotes doubled (RFC 4180); lines end in CRLF; the file starts with U+FEFF so spreadsheet apps read UTF-8. The task headers are the CSV importer's column names (`profile_csv.go`): names for project, section and labels (joined with ", "; a name holding a comma or quote is quoted inside the cell, which the importer's labels split now honours), `parent` as the parent task's id (the importer resolves it against `id`), priority 1–4, `due_date` and `due_time` from the floating `due`, `completed_at` and `created_at` as ISO 8601 UTC, `recurrence`, `deadline` and `start` as stored, and `reminder` as the pending relative reminders' minutes before (the importer's sign) or absolute instants, joined with "; ". A task without a title is left out and counted (the importer refuses it). Notes: `id`, `title`, `project`, `labels`, `created_at`, `description` (the Markdown projection). Tombstones are left out: a spreadsheet is for reading, the JSON keeps the Trash.

A cell that begins with `=`, `+`, `@`, a tab or CR, or with `-` not followed by a space, a tab or a digit (after any `'`), gets one more `'` in front, the usual guard against formula injection. The file is not only the person's own text: shared projects carry other members' titles, notes and comments, so a member could plant a formula that runs when the person opens the file. `- item` (a Markdown list) and `-30` (a negative number, as a reminder offset) are left alone; a cell such as `-1+1` stays a formula in some apps, the price of keeping numbers readable. The CSV importer strips one `'` when it is followed by `'`s and one of those characters, so the round trip holds (`'=x` → `''=x` → `'=x`).

CSV is built from the same readable document (D1), so both files share one source and the plaintext rules.

### D4. Where it sits in Settings

One row, **Readable copy**, in Settings → Data under **Export**. For an encrypted account it has **JSON**, **Tasks (CSV)** and **Notes (CSV)**; for any other account the two CSV buttons (its JSON export is already readable). Disabled with a short status while offline, and on an encrypted account while locked. On an encrypted account each button opens a `ConfirmDialog` (tone default) with one line: "This file is not encrypted. Anyone who has it can read your tasks and notes." Files are saved through `saveFile` (browser anchor, or the shell's save dialog). The module is loaded on click, so the first load does not grow.

Interface budget: one settings row; no chrome above a list, no task property, no sidebar destination, no scroll region, no shortcut.

### D5. Re-import into an encrypted account (deferred)

The security constraints: a value is sealed only through the normal stamp-checked v2 write path (an op created on the device, sealed by `prepareOutgoing` with its own timestamp at upload), never by an authenticity-only reader or the relay, and nothing produces a fresh v2 value for text the server chose.

No path that meets them exists today:

- **Server import (today).** The file goes to the server and becomes plaintext ops; the server sees every title. Encrypt-on-sight then seals whatever plaintext the server serves: text the server chose. After the writer release that is a fresh v2 value for server-chosen text, which is exactly what the constraint forbids. Rejected.
- **Relay encrypt answers.** The relay seals what the server asks for. Rejected for the same reason.

The options for a later change, which this change does not implement:

1. **Import on the device for encrypted accounts.** The browser parses the own-format file, maps ids like `plan_own.go`, and writes through `mutateMany`, so every value is sealed at upload by `prepareOutgoing` with its op's timestamp. The text comes from the person's file, never from the server. Cost: a second planner (ids, workspaces, limits, duplicates) and undo, which today is a server job.
2. **Structure on the server, content on the device.** The device strips every content field before upload (an import option such as `content: "device"`), the server imports the rest as today and returns the source-to-entity id map of the job (`import_items`), and the device then writes the content fields through `mutateMany`. The server never sees plaintext; undo stays a server job. Cost: one option, one read of the job's map, and a two-phase job whose content phase must resume after a reload.
3. **Refuse the readable format on encrypted accounts** until 1 or 2 lands, with a message that says why. Small, but it also blocks moving a plaintext account's export into an encrypted one, which works today with the plaintext window.

Recommendation: option 2, with option 3 as a stop-gap only if the owner wants the plaintext window closed sooner. Until then the docs say that importing a readable copy into an encrypted account sends its text in plaintext before a device encrypts it again.

## Data model impact

None. No op field, no table, no route. `TestGeneratedOpSchema` is unchanged.

## Size and performance

No dependency, no image size change. The module is a lazy chunk of a few kilobytes. Building the file reads the export once (as the download does) and one `bulkGet` per collection from IndexedDB; a 10,000-task account holds both in memory once, like the attachment save path already does for a file.

## Risks / Trade-offs

- [The file is plaintext on disk] → the warning before every download on an encrypted account, and the docs.
- [A cell starting with `=` runs as a formula in some spreadsheet apps, and shared projects put other people's text in the file] → the `'` guard (D3), undone by the CSV importer; the docs mention it.
- [The server's skeleton and the local data can disagree: a row the server has that the device has not pulled yet] → its envelopes are left out and counted (D2); syncing first fixes it.
- [Re-import into an encrypted account still has a plaintext window] → documented; D5 lists the fix.
