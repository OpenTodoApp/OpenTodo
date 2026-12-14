# Tasks

- [x] 1.1 `DragGhost` draws the ghost's time line first (start–end, and a resize's length) and the title on the lines that fit under it, clipped; resize ghosts of tasks, slots and events carry `resize`. Verify: `dragGhost.test.tsx` (a 90-minute resize of a long title reads "09:00–10:30 1h 30m", and at every length from 15 to 240 minutes the time line and title fit the ghost); the calendar tests pass.
- [x] 1.2 A changelog fragment; `make docs`. Verify: `make docs-check` and `openspec validate --all --strict` pass.
