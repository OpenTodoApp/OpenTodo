# Proposal

## Why

A person with an "every 2 days" habit wants the gap counted from the last time they did it, not from a fixed calendar, and wants to check in on any day, including the days in between (discussion #3688, copied from #2821). Today a habit refuses a rule counted from completion, so a check-in on a day the calendar did not plan records the planned day instead, and those days cannot be filled in afterwards. The maintainer chose to build it (1 January 2027).

## What Changes

- **A habit may count from its last check-in**: a rule such as `every 2 days after completion`, offered in the habit form as **Every few days** with the number of days. Avoidance habits keep calendar rules only.
- **Any day can be kept**: the check-in is for the day it is made, early or late, and the series is then due the rule's days after it. Completing the task from a list, the panel, a key, the API, the MCP tools or a routine does the same.
- **Its days**: each done, tiny or skipped day counts the rule's days from itself; a day so reached before the next record is missed, every other day of its history up to today rests and can be set afterwards; setting or clearing a day moves the next due date after the latest day kept or skipped.
- **Numbers**: streaks, kept and strength read the days it was due as its scheduled days, the same on devices and server (shared vectors).

Not **BREAKING**: no field, migration, environment variable or dependency. Habits with a calendar rule behave exactly as before.

Out of scope: a gap habit split into pieces (rule edits of a gap habit change its rule in place), target and amount options for a gap habit in the form.

Roadmap: none (an enhancement from a discussion; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: "Habit flag" and "New habit and Make it a habit" accept a completion-relative rule; a new requirement "A habit counted from its last check-in".

## Impact

`web/src/lib/habits.ts`, `habitLog.ts`, `habitActions.ts`, `recurring.ts`, `seriesPlan.ts`, the habit form; `internal/habits`, `internal/sync/occurrences.go` (PlanActOn), `internal/agenttools/write_habits.go`, `internal/recurrence` (`Rule.Calendar`); the shared vectors; guides `habits`, `habit-days`, `recurrence`.
