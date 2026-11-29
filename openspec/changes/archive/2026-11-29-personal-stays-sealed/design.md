# Design

## Context

Every scope decision of end-to-end encryption on the device goes through one predicate: a project is personal when the device holds no membership for it (`personalResolver` in `web/src/lib/e2eeSync.ts`, `encryptsTask` and `filesToMigrate` in `web/src/lib/attachments.ts`). Memberships are replaced from every sync response (`storeMemberships`). While the account encrypts, the server refuses every way of sharing a project the account owns, so a project the device holds as personal stays personal until the person turns encryption off.

## Decisions

### D1. A local list of held projects

The device keeps `e2ee.sealedProjects` (`{check, ids}`) in its `meta` table. The predicate becomes: a project is personal when it has no id, is on the list, or has no membership. Every decision above reads it, so the upload, new files, the file migration, the re-write job, its catch-up and `decryptIncoming`/`normalizeOnSight` agree. Tasks, sections, notes, custom fields, routines, comments, time entries and attachments follow their project as today, so one id covers all of a project's content.

Alternatives considered: marking ops at write time (the generalisation of the import's `seal` mark) covers the edits queued at that moment; the list covers every later edit as well. A per-row mark would need a schema or index change and still needs a project-level answer for new rows. The list is one key, read once per batch.

### D2. When a project joins the list

A project joins on evidence that it is personal under the account key:

- **Created here.** `prepareOutgoing` adds a project whose creation (`created_at`) it uploads in the person's own scope.
- **Turned on.** When encryption turns on for this device (`setEnabled` from off to on: the person's own choice here, or the account's state adopted from another device), it adds every project it holds without a membership, with the memberships stored before that answer. A membership that names another owner for a project this device created (`_clock.created_at.device` is this device) does not count here. A device without the key yet keeps these ids in `e2ee.sealedProjectsPending` and adds them at its next unlock (`storeKey`).
- **Received sealed.** `decryptIncoming` adds the project of every incoming content value of a project, task, section, comment, note or time entry that is an envelope and authenticates under the account key. A note's or time entry's value counts only while it is the field's current value in the batch and the stored row: older clients sealed some superseded ones in shared projects. This runs before the response's scopes are stored. The project of a task, section, note, comment or time entry is the one the batch and the stored rows give it; a project named that way that is shared with the person would be sealed on this device, which keeps its content readable on this device and affects only how it is uploaded from here.
- **Held on the device already.** Once per device, it adds every project whose own, task or section content it holds marked as ciphertext the server stores (`_e2ee.wire` `c`), so a device that updates keeps its existing projects.
- **Import content.** A seal-marked import op is sealed whatever its target's scope, and adds its project (D5).

### D3. Scopes before rows

`sync.ts` stores a response's memberships before it applies the response's operations, so an exchange that stops part way never leaves rows of a shared project without their scope. The rows of a project the person no longer belongs to are purged first, as before; the server sends no operations for such a project. Encrypt-on-sight (`normalizeOnSight`) reads the scope again once the response's memberships are stored, so it re-writes plaintext only in a personal project.

### D4. Bound to the key, forgotten only by the person

The list carries `check`, a value sealed with the account key under the entity `meta`, id `sealedProjects`. When the device stores a newly unlocked key, it opens `check`; a list whose check does not open with that key is discarded, and the next addition starts a new one. That is the only place a list is discarded on a key change; every scope decision reads the ids, locked or not. The record's `createdAt` is not used. `setEnabled(false)`, reached only from the person's own choices (Turn off encryption, Turn off after a missing key record, Turn off without the key), writes `e2ee.enabled = false` and deletes the list in one `meta` transaction. The screen offered after a missing key record says that this device's projects are then written in plaintext.

### D5. Hold sealed, never drop

A value for a held project is sealed with the account key like any personal value. The server accepts a content envelope in any scope (`checkStamp` checks only the stamp), so nothing server-side changes. The encrypted import's marked ops (`encrypted-reimport` D4) are sealed and their project joins the list: the local value and the server's value stay the same, the outbox needs no revert, and the import's count of written values stays true.

### D6. The re-write job only encrypts while the account encrypts

The encrypt job and its catch-up re-write values only into ciphertext, and only in the person's own scope. They never write a value back as plaintext while the account encrypts; the decrypt job, which runs after the person turns encryption off, is the one path from ciphertext to plaintext.

## Data model impact

One local `meta` key, never synced. No op field, `TestGeneratedOpSchema` unchanged, no wire format change, no table or index change. Image size and runtime memory: unchanged (a list of project ids).

## Risks / Trade-offs

- [One more read of the list per batch, one decryption per unlock] → a few hundred ids at most; the list is written only when it grows.
- [A project shared by the person on another device while this one still encrypts] → this device pauses on the missing key record until the person turns encryption off here, or starts a new list when it unlocks with a new key (D4).

## Interface budget

One sentence added to an existing confirmation; no other screen change.
