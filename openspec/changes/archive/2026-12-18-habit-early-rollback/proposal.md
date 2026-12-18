# Proposal: Early check-in rollback

## Why

A habit checked in early (current occurrence in the future) completes that future occurrence and rolls the series past it, with no way back: uncheck only looks for today's record, and the day menu won't touch future dates. The series ends up on a future date the user can't restore.

## What changes

- Check-in logs today whenever the series is due today or earlier and today is scheduled (already shipped in `habit-checkin-today`); a future current occurrence checked in early keeps early completion, but can now be rolled back.
- Uncheck also rolls back a completed future occurrence: it deletes that record and moves the series back to the occurrence's own date.
- The day menu can clear a future day that has a record (an early check-in), with the same rollback when the series has rolled past it.

## Out of scope

- Clearing arbitrary future dates (only the current occurrence).
- REST/MCP clear of future dates (still refused); rollback is via the app's uncheck/day-menu.

## Roadmap

No new ROADMAP.md item; this completes the check-in behavior in the Habits area.
