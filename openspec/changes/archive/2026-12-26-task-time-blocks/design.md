# Design

## Context

`time-blocking` D1 made a block the task's `due.time` plus `estimate_minutes`. Reminders, recurrence, Today, Upcoming, overdue, CalDAV and calendar sync all read `due`. Issue #3569 asks for several hand-placed blocks per task. The maintainer chose "A · Blocchi liberi" from three directions (canvas "Un'attività in più blocchi", 2026-12-26): add with a modifier drag or from the task panel, a list of blocks with their total in the panel, "n of m" on each block, no total estimate to decide first.

## Goals / Non-Goals

**Goals:** several blocks per task, placed by hand; nothing changes for a task with one block; no new entity, no new route; every placement reachable from the keyboard.

**Non-Goals:** automatic splitting, per-block reminders, blocks on repeating or zoned tasks, integrations beyond carrying the field.

## Decisions

### D1. The other blocks are one additive list; `due` stays a block
`task.time_blocks` is `[{date, time, minutes}]`, the task's blocks besides the one at `due` + `estimate_minutes`. Not a `time_block` entity: a list on the task keeps the calendar a projection of task rows (no joins, no new table, no new sync entity), and a person plans a handful of blocks, not hundreds. Limit 20.
- Alternative: an entity per block. Rejected again: it would need its own ops, scope checks, export and deletion rules for a handful of rows per task.
- Alternative: a separate `scheduled` field. Rejected: it doubles "when" in every view (`time-blocking` D1 still holds).

### D2. The due block is the last one
Whenever this client writes blocks, it writes the latest block as `due` (with its length as `estimate_minutes`) and the others, in time order, as `time_blocks`, in one batch. So a task is not overdue while a block is still ahead, reminders fire before the last block, and lists, CalDAV and the assistant read a sensible do-on date without knowing about blocks. Readers do not rely on the order: the grid draws the due block and every listed one, skipping an exact duplicate of the due block.

### D3. Writes
Move, resize, add and remove each rewrite the three fields in one `mutate` batch with Undo. Last-writer-wins per field: two devices editing different blocks offline converge on one device's list (the later), as `labels` does. Completing a task (D5) writes `time_blocks` in the completion batch.

### D4. Drawing
`calendarDays` adds one entry per listed block on its day, keyed `tb:<task id>:<index>`, laid out with the other blocks and counted by `dayLoad` on its day. It looks like the task's block, with "n of m" in time order. It is not in the keyboard order of the grid (the panel is the keyboard path, D6); a click selects and opens the task as a block does. The right-click menu reads the task id from the key.

### D5. Completion
Completing removes the listed blocks whose start is after now; started ones stay, drawn as past. The due block stays as the due. Reopening does not bring removed blocks back (Undo of the completion does).

### D6. Adding and the keyboard
`Alt`-drag (Option on a Mac) adds a block at the drop place with the dragged block's length. The task panel's Time blocks section, shown for a task with a do-on time and not repeating or zoned, lists every block (the due block included) with a date field, a time field, a length field and remove, and **Add a block** (next day, same time and length). The panel shows the section only when the task has more than one block, or as the single **Add a block** row under the estimate otherwise.

### D7. Interface budget
No new chrome above lists, no new shortcut, no new task property in rows (the estimate shows the planned total), one scroll region unchanged. The pattern reuses the calendar block and the panel's field rows (docs/design-patterns.md: blocks, panel fields).

## Data model impact
Additive field `task.time_blocks` in `internal/sync/ops.go` `Schema` with kind `time_blocks` (checker in `kinds.go`); generated TypeScript type and default. No migration. Not content.

## Size
No dependency, no image or memory change; about 2 KB gzipped in lazily loaded chunks.

## Risks / Trade-offs
- [Concurrent edits of different blocks lose one] → rare for a personal plan; the whole-list register converges, and Undo is there.
- [An older client moves the due block] → it writes `due` only; the list keeps the others; D2's order is restored at the next write from this client.
- [Today does not list the task on a middle block's day] → the Day view shows it; a follow-up can add it if people ask.
