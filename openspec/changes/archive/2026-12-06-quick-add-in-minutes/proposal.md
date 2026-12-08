## Why

Quick add reads `in 2 hours` as that clock time from now, but `Call back in 10 minutes` or `Take the pizza out in 15 min` stays in the title with no due time. A short relative time is the most natural way to say "soon" for a reminder-like task, and the minute words are already in every bundled vocabulary for reminder offsets (`remind me 30 minutes before`).

## What Changes

- `in N minutes` (and `in N min`, `in a minute`, and the minute words of every bundled language: `in 10 Minuten`, `dans 10 minutes`, …) sets the due date and time to now plus N minutes, like `in N hours` does with hours.
- Past midnight the date moves to the following day, as it already does for hours; `in 3 hours` at 22:45 is 01:45 the next day.
- The phrase fixes its own date, like `in 2 hours`, so "A time already past today means tomorrow" does not apply to it.

Out of scope: seconds; combined durations such as `in 1 hour 30 minutes` or `in 1h30`; repeating every N minutes or hours (`every 3 hours`, #1735), which the recurrence grammar does not express; reminder phrases, which already read minutes. Advances the ROADMAP's quick-add work.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: a new requirement "Relative times in hours and minutes" states how `in N hours` and `in N minutes` resolve.

## Impact

- `web/src/lib/nlp/dates.ts` and its Go port `internal/quickadd/dates.go`: `inHoursAt` becomes `inTimeAt` and also reads the minute unit.
- `web/src/lib/nlp/quickadd.vectors.json`: cases for minutes, a German phrase, and minutes and hours past midnight.
- `docs/quick-add.md`: the date table names `in 20 minutes`.
- No op, field or sync change: `due` keeps its floating `{date, time}` form. The parse route `/api/v1/quick-add/parse`, `ot add --natural` and routines use the Go port and gain the phrase too.
