## Context

`completed_by` (completed-date-filters D5) records who completed a task as an ordinary task field: the app writes it beside `completed_at`, and `ApplyStrict` adds it to server-side completions. Nothing records who created a task; the op log's `actor` does, but only until the Trash purges the log, and reading it would need a join in every API read and in exports. A household app on the REST API (OpenTodoFamily) needs "who added this" for shopping items, chores and meals in shared projects, including tasks people add in OpenTodo's own apps.

## Goals / Non-Goals

**Goals:**
- `created_by` on every new task, whichever client or server path creates it, returned wherever tasks are returned.
- The value can be trusted: written once, at creation, and never rewritten by a client.

**Non-Goals:**
- Any interface in OpenTodo that reads it.
- Back-filling tasks created before the field.

## Decisions

### D1. One additive task field

Data model impact: one task field `created_by`, `kNullableString` (an account id or null), default null, never renamed. Not content: an account id, not user text, so it stays plaintext for encrypted accounts, like `completed_by` and `assignee_id`. No migration; rows without it read as null.

- **Alternative: derive it from the op log's actor of the earliest `created_at` op.** Rejected for the same reasons as D5 of completed-date-filters: the log is purged with the Trash, clients never hold it, and exports and the API would need a join.

### D2. Server-side creations are stamped in `ApplyStrict`

`StampCreatedBy` adds, for each task `created_at` op of the batch without a `created_by` op for the same task, an op `created_by` = the acting user, with the same timestamp and device and the id `ids.NameID("created_by", <created_at op id>)`, so a retried keyed request stays a duplicate. Only creations are stamped: before applying, `ApplyStrict` looks up which of the batch's tasks the server already holds (`scope_fields`, indexed by entity and id); a `created_at` written to one of those (a CalDAV update, a REST PATCH) is an edit and adds nothing. This covers REST, the assistant tools, CalDAV, email to task, automation rules and routines, calendar sync, agent accounts and the demo seed. An empty user id writes null.

### D3. The sync path is not stamped: devices write it

`Apply` (devices) stores ops as sent, as for `completed_by`. The engine writes `created_by` in `mutateMany`: a task patch with `created_at` and without `created_by`, for a task the device does not hold yet, gets the signed-in account. The web app is the engine of the iOS and Android apps too (`mobile/README.md`), so every OpenTodo app writes it, offline included, with the creating batch's clock.

Stamping device batches on the server was considered and rejected:
- A pull skips the ops of the requesting device (`pullPage`, `op.Device == device`). A server-added op carrying the device's id would never reach the device that created the task: that device would hold null while every other replica holds the id, which breaks convergence.
- Carrying the server's device id instead would work, but it writes into a device's batch ops the device never sent, which completed-date-filters D5 rejected (the server stores ops as sent), and it would credit the wrong person for a cross-scope copy made by an older client (the mover, not the creator).

Clients that do not write the field yet (an app version from before this change, the Obsidian vault, `ot` through REST excepted) create tasks with null, "unknown", like a completion made before `completed_by`.

### D4. Written once

The resolver refuses a task `created_by` op (reason `created_by_set`) when the scope holds a non-null value and the op names another one (null included), and when the scope holds the task without a value unless the same batch writes the task's `created_at`. Sending the stored value again is accepted. So a value is written by the batch that creates the task, or by a copy into another sharing scope (which writes `created_at` and keeps the original's `created_by`, null when unknown: `COPY_FIELDS`), and never after. A device whose op is refused gets the server's value back like any refused op.

REST explains it: a create may name only null or the caller (both dropped, so the stamp applies), a PATCH only the stored value (dropped); anything else is `400 invalid_input` before anything is written, and a refusal from the resolver maps to the same answer. Agent-token creates accept `created_by: null` like `completed_by: null`; agent-token patches refuse it like any field they do not take.

Convergence: refusals depend on arrival order, but the server holds one value and every device adopts it (a refused writer gets the winning op back, the others pull it).

### D5. Occurrence records and split pieces carry the series' creator

A record is a derived row of its series: whoever added the chore added each of its occurrences. `recordFields` (Go and `lib/recurring.ts`) copies the series' `created_by`, writing null when the series has none, so neither the server stamp nor the app's adds the writer. This covers completing, skipping and editing one occurrence, Away, habit logs and split pieces. `created_by` joins `occurrenceFixed` and `splitFixed`, so the occurrence and split routes refuse it in their changes.

### D6. Returned wherever tasks are returned

REST task JSON is the stored fields, so `created_by` appears in lists, single reads, write responses and the export once written (absent or null when unknown). The assistant tools' task view (`taskOut`) gains `created_by` when known. `ot` documents it in `internal/cli/schema/task.json`. The History tab hides it: the creating version already reads "Created by …" from the op log.

## Risks / Trade-offs

- **Older clients create tasks with null** until they update; the web app ships with the server, the native apps load it.
- **A legacy task copied into another project stays null**: the copy keeps "unknown" rather than naming the mover.
- **`ApplyStrict` reads before writing**: one indexed query per batch with task creations.

## Migration Plan

No migration: existing tasks read null. Rolling back leaves stored `created_by` ops in the log; an older server refuses new ones as `unknown_field`, which current clients hold and retry later.
