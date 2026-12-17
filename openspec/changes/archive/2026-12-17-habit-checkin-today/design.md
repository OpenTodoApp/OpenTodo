# Design: Check-in logs today

## Decisions

### D1: Today-log planner shared by UI, widget and reminder entry points
- New `planTodayLog` in `web/src/lib/habitLog.ts` (and its Go port in `internal/habits/view.go`): writes today's record via the existing `planPastDay` logic, then — only when `series.due <= today` and today belongs to the series piece itself — rolls the series with `moveDates(series, next, today)` where `next = nextFree(rule, due, today, today, taken, except)` (taken/except from `seriesBudget` excluding today's record, mirroring `planCompletion`).
- `checkIn` and `skipToday` in `web/src/lib/habitActions.ts` use it for plain build habits when today is scheduled (`scheduled(rule, due, today)` or a record for today exists); otherwise they keep the existing occurrence path. Target habits keep the #2648 today-record-no-roll path; amount habits keep tallies.
- The Android/iOS widget completion (`applyWidgetComplete`) and notification Done route habits through `checkIn`, so they inherit the behavior; an Upcoming-widget tick naming a future occurrence (`<id>@<date>`) keeps occurrence completion for that date.

### D2: `planLog` / `PlanLog` change only the overdue-today branch
- `date == due` keeps `planCurrent` (occurrence semantics for explicit dates, including early logs).
- `date == today && due < today` becomes the today-log (record + roll) when today is scheduled; when today is unscheduled it keeps `planCurrent` (catch-up completion).
- End condition (`until`/`for N times`): when the roll finds no next date, the today-log completes the series like `planCurrent`'s end path.

### D3: No day-state or stats change
- `habitDays`/`dayState` and `habitStats` are untouched: the pending circle still marks `series.due` before check-in, and streaks still walk back from the day before the current occurrence. After a today-log the roll puts `due` past today, so today's record joins the streak immediately.

## Data model & size impact
- No schema or sync change; no new dependencies; negligible bundle delta.
