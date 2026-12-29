## Context

A write call becomes one batch of ops with ApplyStrict, all with the caller's device `agent:<token-id>` and one server timestamp, stored in one transaction. The server clock never issues a timestamp twice, so (device, timestamp) names one call. The op log keeps every op, the losing ones included.

## Decisions

**D1. The write id.** `w1.<ts>.<seq>.<n>`: the call's op timestamp, the `ApplyResult.Seq` it answered (its last op, since the batch is one transaction) and the number of ops stored. The undo reads back the ops with the caller's own device and that timestamp in the seq window ending there (widened by a small slack for ops the same transaction added), so the lookup is bounded by the `(user_id, seq)` index. Nothing new is stored. A forged id finds nothing: only the caller's own device and user match, and the window is capped.

**D2. Preview, then an ordinary write.** Without `confirm` the tool plans and changes nothing. With it, the restore is a ChangeSet like any write tool's: the permission gate, per-minute and daily limits, `agent.write` audit, ApplyStrict as the user (roles in shared projects are checked per op) and history labelled as the assistant. Its result has its own `write_id`, so undoing the undo puts the call back.

**D3. Conflicts as the app's Undo.** For each field the call set: if another op on that field wins over the call's op under last-writer-wins (written since by anyone, on any device), the field is left and reported `changed_since`; otherwise the value restored is the winning value among the ops before it, or the schema default when there was none. An entity the call created (it set `created_at`) goes to the Trash (`deleted_at`), unlike the app without field checks: if any op on it came after the call (another device or a later time), or a created project now holds tasks, it stays and is reported `changed_since`, so an undo never throws away someone's work. One already in the Trash is reported. Opaque document fields and pending appends are reported `not_undoable`.

**D4. Reach.** Only the token that made a write, only within 7 days (well inside the 30 days before compaction thins note revisions), only ops in scopes the user still reads, and never a write that touched a project now kept away from assistants, nor one whose restored `project_id`, parent or section would place something in such a project. A preview longer than 200 fields that would hide a restore is refused, so a confirm never restores what the preview did not show. Not offered to tokens limited to workspaces, agent accounts or the in-app assistant.

## Data model

None. The restore is new ops with the current server time; devices offline at the time converge at their next sync by last writer wins, and a device that wrote the same field offline with a later stamp keeps its value, as for any edit.

## Risks / Trade-offs

Restoring an older value is a new write: a device that edited the field offline before the undo but syncs after it loses to the undo only if its stamp is earlier, as for any concurrent edit. No container size or memory change.
