# Proposal: Check-in logs today

## Why

Habit check-in currently completes the series' **current occurrence** (`series.due`), not the logical today. A daily habit due yesterday and checked in today records *yesterday* and rolls to tomorrow, leaving today missed — the opposite of what a habit check button should do, and the reason the Android Today widget check felt wrong.

## What changes

- A build-habit check-in (and skip) on a **scheduled today** logs **today** (done/tiny/skipped record for today), not the overdue current occurrence.
- When the series is due today or earlier, the same batch rolls the series to the first scheduled date **after today**; intermediate missed days stay missed (no backfill).
- When today is **not scheduled**, check-in keeps the existing occurrence behavior (early check-in of a future occurrence, or catch-up completion of the overdue occurrence).
- Target and amount habits keep their existing today-based behavior; avoidance habits are unchanged.
- Explicit-date logs (`log_habit`/`POST …/log` with `date` equal to the due date) keep occurrence semantics; only the default/today log changes.
- Uncheck-today already removes today's record and rolls the series back, so it now works after an overdue check-in too.
- No schema, sync, or native-shell change.

## Out of scope

- Backfilling missed days (still impossible by design).
- The pending circle / day-state display for an overdue series before check-in (unchanged).
- Completing habits from plain task lists (Upcoming/project rows) — still occurrence completion.
- CalDAV occurrence routes (still occurrence-based).

## Roadmap

No new ROADMAP.md item; this corrects check-in behavior within the Habits area.
