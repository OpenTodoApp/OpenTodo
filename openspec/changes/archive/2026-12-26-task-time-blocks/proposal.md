# Proposal

## Why

Some tasks are one piece of work that takes longer than one sitting: "Proofread the manuscript" is nine hours of the same work, with one outcome and one deadline. Issue #3569 asks to plan it as three 3-hour blocks in the week. Today a task has one do-on time, so it is on the calendar once and placing it again moves the block. The workarounds hurt: subtasks named "Session 1" and "Session 2" mix the calendar with the work and spoil the progress count, and estimating each chapter in advance is guesswork.

The archived `time-blocking` design (D1) rejected a block entity because "a task has at most one block in practice". For long, focused work that is not so. The maintainer reviewed three directions on 2026-12-26 (computer and phone, canvas "Un'attività in più blocchi") and chose "A · Blocchi liberi": blocks placed by hand, any number, each with its own start and length.

This is an evolution of the existing time blocking (the maintainer's rule of 2026-12-26: small evolutions of what exists are welcome). It advances no ROADMAP.md item.

## What Changes

- **One task, several blocks.** A task with a do-on time can have more time blocks besides the one at its due time. Each block has its own day, start and length; title, notes, subtasks, labels and deadline stay shared. A task with one block is exactly as today.
- **Adding a block.** In Day and Week, dragging a block with `Alt` (Option) held adds a block where it is dropped instead of moving it. The task panel's **Time blocks** section lists the blocks with their total ("9 h") and has **Add a block**, which adds one on the next day at the same time and length. A plain drag still moves only the dragged block.
- **Editing and removing.** Each block is moved and resized like a block today. In the panel each block has a day, a start and a length to change from the keyboard, and a remove button.
- **The grid.** Every block is drawn on its own day in the task's hue with its completion circle, and says which it is ("2 of 3"). Capacity counts each block on its own day.
- **Passing and completing.** A block that passes does not complete the task. Completing the task removes its blocks that have not started yet; those that have stay as a record.
- **Lists stay calm.** The task's due is its last block, so it is not overdue while a block is still ahead; a row shows the planned total as its estimate.

## Out of Scope

- Splitting a total estimate into blocks automatically (Motion, Reclaim): blocks are placed by hand ("No autopilot").
- Blocks on a repeating task: Add a block is not offered on one, and its occurrences carry no blocks.
- Blocks on a due fixed to a time zone: not offered.
- Today and Upcoming listing the task on each block's day; Month and Plan rows per block; reminders per block; the right-click menu entry. Follow-ups if asked.
- Integrations: REST and export carry the field as any task field; CalDAV, calendar sync, calendar feeds, the vault, the CLI and the assistant tools see the task at its due as today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `time-blocking`: added requirements "Several time blocks for one task", "Adding and changing blocks" and "Blocks when a task is completed".

## Impact

- **Data model and op schema:** one additive task field `time_blocks` (kind `time_blocks`, default `[]`): an array of at most 20 `{date, time, minutes}`, a floating day and wall time and a length of 1 to 1440 minutes. Not content: plaintext like `due` on an encrypted account. Older clients store and forward it untouched and draw only the due block.
- **Sync:** one whole-list register with last-writer-wins, like `labels`. Adding or moving a block writes `due`, `estimate_minutes` and `time_blocks` in one batch.
- **API:** no new route. `time_blocks` is in task representations and accepted on `PATCH /api/v1/tasks/{id}`, refused as `invalid_input` when malformed.
- **Bundle:** no dependency; about 2 KB gzipped, in the lazily loaded calendar and task panel chunks.
