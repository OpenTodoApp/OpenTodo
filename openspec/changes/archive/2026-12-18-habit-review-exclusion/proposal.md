# Proposal: Habit series in Close the Day

## Why

Close the Day's unfinished list (`daySummary` in `lib/closeDay.ts`) is built from `todayList`, so an overdue habit series appears as an overdue task with carry-over decisions (reschedule/park/complete) that don't apply to it — completing or moving it as a task breaks its streak anchor, and avoidance habits (never overdue by definition) still read "Overdue." Every other surface already separates habits out of task lists (Today rows, widgets, glance ring).

## What changes

- `daySummary` excludes habit series (`habit: true`) from `unfinished` and from `planned` (`unfinished.length + done`). Habits remain visible in the Habits destinations and in the weekly review's Habits section.
- No change to habit logging, streaks, Statistics, or the Completed widget.

## Out of scope

- Showing habits as a strip inside Close the Day (user approved exclusion alone).
- Any change to `todayList` itself (other lists keep their behavior).

## Roadmap

No new ROADMAP.md item; this completes the habits separation within the Habits/Today area.
