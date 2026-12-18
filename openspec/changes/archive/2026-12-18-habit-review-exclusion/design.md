# Design: Habit series in Close the Day

## Decisions

### D1: Filter in `daySummary`, not in `todayList`
- `todayList` is shared by Today, Upcoming, widgets, and the briefing; each has its own habit handling already. Filtering only the Close the Day input keeps the change to one surface.
- `daySummary`'s `unfinished` feeds the Done step rows, the What-moves carry-over decisions, and `planned`. Excluding habit series there removes all three at once, so habits can no longer be rescheduled/completed as tasks at close (which would break their streak anchor).

### D2: Exclusion alone, no habits strip in Close the Day
- Per user approval, habits stay visible in the Habits destinations and the weekly review's Habits section; Close the Day gains no new section.

## Data model & size impact
- No schema or sync change; no new dependencies; negligible bundle delta.
