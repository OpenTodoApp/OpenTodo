# Design

## Context

Every scope decision of end-to-end encryption on the device goes through one predicate: a project is personal when the device holds no membership for it (`personalResolver` in `web/src/lib/e2eeSync.ts`, `encryptsTask` and `filesToMigrate` in `web/src/lib/attachments.ts`). Memberships are replaced from every sync response (`storeMemberships`, applied after the response's ops). While the account encrypts, the server refuses every way of sharing a project the account owns, so a project the device holds as personal stays personal until the person turns encryption off.

## Decisions

### D1. A local list of sealed projects

The device keeps `e2ee.sealedProjects` (a list of project ids) in its `meta` table. The predicate becomes: a project is personal when it has no id, is on the list, or has no membership. Every decision above reads it, so the upload, new files, the file migration, the re-write job, its catch-up (which would otherwise write ciphertext of a "shared" project back as plaintext) and `decryptIncoming`/`normalizeOnSight` agree. Tasks, sections, notes, custom fields, routines, comments, time entries and attachments follow their project as today, so one id covers all of a project's content.

Alternatives considered: marking ops at write time (the generalisation of the import's `seal` mark) covers the edits queued at that moment; the list covers every later edit as well. A per-row mark would need a schema or index change and still needs a project-level answer for new rows. The list is one key, read once per batch.

### D2. When a project joins the list

`prepareOutgoing` adds every project in the local `projects` table that has no membership, right before it prepares each batch, while the account encrypts. Each sync request is preceded by this step, so a project the device held as personal is on the list before any response that could carry a membership for it. The step writes only when the list grows.

The rows of a response are applied before its memberships are stored, so recording at that point would put a project first received with its membership (a new device joining a shared project) on the list. Recording before the upload sees only rows from earlier exchanges, whose memberships are already stored: such a project stays plaintext.

A seal-marked import op whose target is no longer personal is sealed anyway and adds its project (D4).

### D3. Only the person's action returns to plaintext

`setEnabled(false)` in `web/src/lib/e2ee.ts`, reached only from the person's own choices (Turn off encryption, Turn off after a missing key record, Turn off without the key), deletes the list. A key record that goes missing pauses sync instead (encryption-state-integrity), so the list stays. Turning encryption on again starts from an empty list, and projects shared meanwhile have memberships, so they stay plaintext.

### D4. Hold sealed, never drop

A value for a project on the list is sealed with the account key like any personal value. The server accepts a content envelope in any scope (it never decides on scope for ciphertext; `checkStamp` checks only the stamp), so nothing server-side changes. The encrypted import's marked ops (`encrypted-reimport` D4) are sealed instead of dropped, and their project joins the list: the local value and the server's value stay the same, the outbox needs no revert, and the import's count of written values stays true.

## Data model impact

One local `meta` key, never synced. No op field, `TestGeneratedOpSchema` unchanged, no wire format change, no table or index change. Image size and runtime memory: unchanged (a list of project ids).

## Risks / Trade-offs

- [A project first received together with its membership is plaintext] → as for every shared project; on an honest server only projects of other accounts arrive that way.
- [One more read of the project keys and memberships per batch] → a few hundred ids at most; the list is written only when it grows.
- [A project shared by the person on another device while this one still encrypts] → this device pauses on the missing key record until the person turns encryption off here (D3).

## Interface budget

No screen changes.
