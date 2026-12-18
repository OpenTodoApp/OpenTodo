# Design: anytime-drop

## Decisions

**D1. Mirror Today's drop.** `taskDrop.anytime` (`'anytime'`) marks the sidebar's Anytime entry with the same drop ring as Today; `dropUndoable('anytime')` calls `anytimeDropUndoable`, which writes `unschedulePatch` (`inbox-drop-unplaces` D1) for each open ticked task in one batch. The deadline is not part of the schedule, so it stays (the maintainer's rule); a task with a deadline therefore shows by its deadline, not in Anytime, and the toast says what changed ("Date removed from 1 task") rather than where it went.

**D2. Repeating tasks keep their schedule** (`inbox-drop-unplaces` D2): clearing a series' date would end it. The toast names or counts them after the count of cleared tasks.

## Data model and convergence

No new field and no new op type: `due`, `start`, `sector`, `evening` and `day_part` are written together, locally first, through the outbox, and converge by last-writer-wins. Undo writes the previous values back.

## Interface budget

No new control, row, shortcut, sidebar destination or scroll region: an existing destination gains the drop ring.

## Dependencies

None; no effect on image size or memory.
