## Context

The quick-add parser (`web/src/lib/nlp`, ported line for line in `internal/quickadd` and pinned by the shared vectors) reads a line against the logical today (`today`) and the wall clock (`now`). A time without a date resolved to `today`; a rule without a date to its first occurrence on or after `today`. The server's `/api/v1/quick-add/parse` route, `ot add --natural` and routines' quick-add lines use the Go port; the assistant and MCP tools take structured dates and do not parse lines.

## Decisions

### D1. Past means strictly before now, on the real clock

A time `T` on `today` is past when it is earlier than now, at minute precision; exactly now is not past (it is due now, not in a day). When the logical today runs past midnight (the day start, 0 to 360 minutes), `now` before the day start belongs to the calendar day after `today`, so the comparison adds a day to `now`: at 01:00 with a 04:00 day start, `today` 16:00 and `today` 02:00 are both past and become the next day, which is the calendar today. The context gains an optional `dayStart` (`DayStart` in Go), 0 when absent, which is right for callers whose `today` is the calendar date (the parse route, the CLI).

### D2. Only a line without a day moves

The day moves only when the line has a time, no date phrase (including `today`, `tonight`, the part-of-day words and weekdays), no time that fixes its own date (`in 2 hours`), and no recurrence start phrase. A recurrence then counts from tomorrow: its first occurrence on or after tomorrow is the first one whose time is still ahead, the same rule the series already uses ("on or after today").

### D3. One instant for the context

`parseClock(ms)` in `lib/dates.ts` returns `{ today, now, dayStart }` from one instant, so the four web callers stop reading the clock twice. The chip needs no change: it formats the parsed due, which is now tomorrow.

## Data model

None: `due` stays the floating `{date, time}`. No dependency, no size change.

## Interface budget

No new chrome: the existing due chip shows the resolved day.
