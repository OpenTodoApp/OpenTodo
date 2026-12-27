## Why

A habit on set days keeps its streak through a holiday, because skipped days neither break nor extend it. A habit with a weekly or monthly target does not: one week away resets its streak, even after Away skipped every day of that week, because its numbers count only done records per period (GitHub issue 3603).

## What Changes

- A past week or month of a target habit that was not met and holds a skipped day is left out of its numbers: it neither breaks nor extends the streak, leaves strength alone and does not make the habit at risk. A period that met its target still counts as met.
- Away already writes those skipped records (also after the fact), so setting Away for a past week now keeps the streak.

## Capabilities

### Modified Capabilities
- `habits`: Target habits.

## Impact

`web/src/lib/habits.ts` and `internal/habits/targets.go` (`targetStats`), with three new shared vectors in `web/src/lib/habits.vectors.json`; a test in `web/src/lib/away.test.ts`; docs `habit-targets.md` and `away.md`. No schema, route or op change.
