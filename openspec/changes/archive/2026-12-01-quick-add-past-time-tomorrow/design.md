## Context

The quick-add parser (`web/src/lib/nlp`, ported line for line in `internal/quickadd` and pinned by the shared vectors) reads a line against the logical today (`today`) and the wall clock (`now`). A time without a date resolved to `today`; a rule without a date to its first occurrence on or after `today`. The server's `/api/v1/quick-add/parse` route, `ot add --natural` and routines' quick-add lines use the Go port; the assistant and MCP tools take structured dates and do not parse lines.

## Decisions

### D1. Past means strictly before now, on the real clock

A time `T` on `today` is past when it is earlier than now, at minute precision; exactly now is not past (it is due now, not in a day). The due date is then the first day after `today` on which `T` is still ahead. When the logical today runs past midnight (the day start, 0 to 360 minutes), `now` before the day start belongs to the calendar day after `today`, so the comparison adds a day to `now`: at 01:00 with a 04:00 day start, `today` 16:00 and `today` 02:00 are both past and become the next day, which is the calendar today; `today` 00:30 is past on that next day too, so it becomes the day after (two days on), the first 00:30 still ahead. The context gains an optional `dayStart` (`DayStart` in Go), 0 when absent, which is right for callers whose `today` is the calendar date (the parse route, the CLI).

### D2. Only a line without a day moves

The day moves only when the line has a time, no date phrase (including `today`, `tonight`, the part-of-day words and weekdays), no time that fixes its own date (`in 2 hours`), no recurrence start phrase, and no deadline of today. A deadline of today (`by today`, `by tonight`, `deadline today`) names the day as surely as `today`: rolling `Call 9am by today` at 10:00 would put the due date after the deadline. A later deadline does not name the due day. A recurrence then counts from tomorrow: its first occurrence on or after tomorrow is the first one whose time is still ahead, the same rule the series already uses ("on or after today").

### D3. One instant for the context

`parseClock(ms)` in `lib/dates.ts` returns `{ today, now, dayStart }` from one instant, so the four web callers stop reading the clock twice. The chip needs no change: it formats the parsed due, which is now tomorrow.

### D4. Routine runs read times on the run's day

A routine run can start late for legitimate reasons: the one-minute tick, catch-up after downtime, or the device run of an encrypted account up to 24 hours after its time. Rolling there would turn `Standup at 9:30` from a 09:00 routine run at 12:00 into tomorrow's standup and double it up the next day. The context gains `rollPastTime` (`RollPastTime *bool` in Go, nil meaning true), and both routine runners (`internal/rules/routine_more.go`, `web/src/lib/rules/run/more.ts`) set it false, keeping the behaviour from before this change. Both also pass the day start, so a device run reads a line exactly as the server does; a shared vector with a day start and the rule off, and use case 47 (a late run), pin it in both languages.

## Data model

None: `due` stays the floating `{date, time}`. No dependency, no size change.

## Interface budget

No new chrome: the existing due chip shows the resolved day.
