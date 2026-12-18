# Design: Early check-in rollback

## Decisions

### D1: Early completion preserved; rollback is the fix
- Check-in keeps its shipped behavior: today-log when due today-or-earlier and scheduled, early occurrence completion otherwise (upstream-pinned).
- `planUncheck` falls back to the latest future record before the series due date when there is no today record: tombstone it and `moveDates` the series back to that occurrence date.
- Day-menu Clear of a future day with a record does the same in `setPastDay` when the series has rolled past it; `editableDay` allows future days with done/tiny/skipped records. REST/MCP future clear stays refused (client-side only).

## Data model & size impact
- No schema or sync change; no new dependencies; negligible bundle delta.
