# Proposal

## Why

While a block on the Day or Week grid is resized, the dashed ghost that shows where it would end reads only its start time and its title, on as many lines as the title takes and without a clip. A long title fills the ghost and covers the block's time line under it, so the new end and length are nowhere on screen (GitHub issue #2938, after #2753 and its fix in #2781, which fitted the block's own title above its time line but left the ghost as it was).

## What Changes

- **The ghost names its times.** The ghost of a drag, a resize or a placement on the Day and Week grid reads its start–end first, and a resize also its length ("09:00–10:30 1h 30m"); the title follows on the lines that fit under it, ending with an ellipsis, and nothing spills out of the ghost. A ghost too short for that keeps one line, the start and the title.

Unchanged: what a drag, a resize or a placement writes; the block itself; the re-plan ghosts; Month, Plan and the all-day lane.

Out of scope: the block's own time line at heights where one title line and the time line do not fit together.

ROADMAP: none (a fix).

## Capabilities

### Modified Capabilities

- `time-blocking`: a new requirement, "The ghost of a drag names its times".

## Impact

- `web/src/app/calendar/DayColumn.tsx` (`DragGhost`), `grid.ts` (`Preview.resize`), `eventGrid.ts` and `CalendarView.tsx` (resize ghosts carry it), `dragGhost.test.tsx`.
- No data change, no new op field, no dependency; no new row or control, so the interface budget is unchanged.
