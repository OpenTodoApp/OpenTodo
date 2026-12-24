## Why

A habit that was not checked in for a few days is overdue: it still stands on the first day it was not checked in. That day and every day after it up to yesterday read as "due" or "upcoming", so the month grid, the thread, the week board and the phone's day strip offer no way to set them. The person cannot record yesterday's run until they have checked in today. On the week board, today's mark of an overdue habit is not a control either.

## What Changes

- The scheduled days of an overdue habit, from the day it stands on up to yesterday, can be set like any earlier day: Done, Tiny version and Skipped, in the month grid, the thread, the week board, the phone's day strip and its hold sheet. Clear is offered only on a day with a record.
- Setting a day after the one the habit stands on writes that day's record alone, as for any past day.
- Setting the day the habit stands on acts on that occurrence as on its own day: the record is written and the habit moves to its next scheduled day without a record. That day can still be before today, but it is never after today, so today is not passed over unrecorded. Target and amount habits keep their rules.
- On the week board, today's mark of an overdue habit checks in, as the check button does.
- On screen, an overdue habit's open days before today read as missed, as any past day without a record does, and its today reads as due. This applies to the board, the grid, the thread, the year, the sidebar mark and the day counts ("3 of 5 today"). The streak and the numbers are unchanged.
- The habits route, the CLI, MCP's `log_habit` and routines log these days the way the app sets them. Logging the day an overdue habit stands on by its own date no longer moves the habit past today.

## Capabilities

### Modified Capabilities
- `habits`: "Month history", "The week board" and "Habits on a phone" cover the days of an overdue habit.

## Impact

- Web: `web/src/lib/habits.ts` (`editableDay`), `web/src/lib/habitLog.ts` (`planSetDay`, `planLog`), `web/src/lib/habitActions.ts` (`setPastDay`), `web/src/app/habits/HabitBoard.tsx`, `web/src/app/habits/DayMenu.tsx`, `web/src/phone/screens/PhoneHabits.tsx`.
- Server: `internal/habits` (`Editable`, `PlanLog`).
- No new field, no op change, no new route. Writes are ordinary occurrence records and series moves, offline and converging as before.

Out of scope:
- Checking in an overdue habit on a day that is the next scheduled one after it (a Mon/Wed/Fri habit due Monday, checked in on Wednesday) still leaves the habit due today.
- **Skip this day** and **Complete** in the task view still act on the day the habit stands on and move it past today.
- A habit with no record before its overdue day loses those days after today's check-in, because its first day moves with it.

Advances no ROADMAP.md item.
