# Design: "A task is changed" trigger

## Decisions

**D1. One new kind, not a wider `task.moved`.** `task.moved` keeps its meaning (moved into the named project). `task.changed` with a field list covers the dates, the project and the rest without an "any project" special case.

**D2. A closed list of plaintext fields.** `due`, `deadline`, `start` (with `start_time`), `project` (`project_id`), `section` (`section_id`), `priority` and `assignee` (`assignee_id`): fields `sync.Schema` does not mark as content, so the server reads them for every account, end-to-end encrypted ones included (`e2ee.ContentFields`). `ruleval.ChangedFields` maps each name to its task fields. At least one field is required, so a routine that adds a label on creation cannot trigger it.

**D3. One event per batch and task, carrying the field names.** `Derive` already receives each winning change with its old and new values; it adds one `task.changed` event listing the trigger fields whose value differs, in a fixed order, and none when the change creates the task (`created_at` is in it). The queued row keeps the names in a new `rule_events.fields` text column (comma-separated, empty for other kinds), added as a late column (`internal/store/columns.go`) because `ALTER TABLE ADD COLUMN` cannot repeat. The worker fires a routine when its fields and the event's intersect. As for every event, `Observe` queues it only when the author has an enabled rule of the kind, and a shared project's batch queues it for the project's routines.

**D4. Loops.** A batch a routine writes carries the routine's device, and `triggered` already refuses an event from a rule's own device: a routine watching priority that sets priority does not fire itself. Routines that set each other's fields are bounded by the existing chain depth and per-minute limits.

## Data model

Additive: a `fields` member on the trigger JSON (rule field `trigger`, already free-form JSON in the op log) and a server-only `rule_events.fields` column. No op field changes.

## Interface

The routine editor's When word list gains *A task is changed*; its details panel (the one schedules and *A task is moved* use) shows seven toggle buttons. No new screen, row of chrome, shortcut or scroll region; the interface budget is unchanged.

## Dependencies

None.
