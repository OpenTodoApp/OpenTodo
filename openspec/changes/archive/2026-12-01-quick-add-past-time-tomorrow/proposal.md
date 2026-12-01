## Why

At 4:05 pm, `Get milk at 4pm` in quick add is due today at 4 pm, a time that has already passed, so the task is overdue the moment it is saved (#2266). Someone who types a time without a day means the next time the clock shows it.

## What Changes

- A time without a date phrase that is already past on the logical today means tomorrow. A time still ahead, or exactly now, stays today.
- A day the line names keeps it: `today 4pm`, `tonight at 7pm`, a weekday or a date stay on that day even when the time has passed. Relative times (`in 2 hours`) are unchanged.
- A recurrence without a date or start phrase starts on its first occurrence whose time is still ahead: `every day at 4pm` at 4:05 pm starts tomorrow, `every friday at 7am` on a Friday at 10:00 starts next Friday. A start phrase (`starting today`) keeps its date.
- The parser takes the day start: with a 04:00 day start, `at 4pm` typed at 01:00 is the next logical day (the calendar today), as the person living in the logical day expects.
- A deadline of today names the day: `Call 9am by today` at 10:00 stays due today, never after its deadline.
- Routine runs keep today's semantics: a run can be late (the one-minute tick, catch-up after downtime, a device run of an encrypted account hours later), so its Create tasks lines read times against the run's day and `Standup at 9:30` never moves to tomorrow.
- The due chip shows the resolved day (Tomorrow) before the task is saved; it already reads the parsed due.

Out of scope: reminder phrases (a moment without a due date already picks today or tomorrow), dates typed in the date picker, and the assistant and MCP tools, which take structured dates rather than quick-add lines. Advances the ROADMAP's quick-add work.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: "Date and time phrases" says a time without a date already past today means tomorrow; a new requirement "A time already past today means tomorrow" carries the rules and their scenarios.

## Impact

- `web/src/lib/nlp/parse.ts` (`dayStart` in the context, `lineDue`), `web/src/lib/dates.ts` (`parseClock`), its four callers (`QuickAdd.tsx`, `TitleField.tsx`, `palette/addFromBar.ts`, `lib/noteTasks.ts`).
- `internal/quickadd/parse.go` (`Context.DayStart`, `parser.today`), `internal/rules/routine_more.go` and `web/src/lib/rules/run/more.ts` (routines pass the day start and turn the rule off with `RollPastTime` / `rollPastTime`).
- `web/src/lib/rules/usecases.json`: a late routine run, run by the server and the device planner.
- `docs/api.md`: `now` of `/api/v1/quick-add/parse` now affects the date.
- `web/src/lib/nlp/quickadd.vectors.json`: three cases whose time was past at the reference 10:00 now resolve to the next day; new cases for every rule.
- No op, field or sync change: `due` keeps its floating form.
