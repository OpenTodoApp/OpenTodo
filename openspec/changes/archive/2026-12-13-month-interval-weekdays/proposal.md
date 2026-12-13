## Why

A rule can say "the last weekday of each month" or "every 6 months", but not both: "every 6 months on the last weekday" (#2664). People coming from Remember the Milk have such rules (`FREQ=MONTHLY;INTERVAL=6;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1`), and today they import as text.

## What Changes

- The grammar reads `every N months on [the] <ordinal> weekday` and `every N months on [the] <ordinal> <weekday name>`, stored as `every 6 months on the last weekday` and `every 3 months on the 2nd tuesday`. `every month on the last weekday` and `every 1 month on …` are stored as the monthly rule (`every last weekday`).
- The months are counted from the month of the current due date, also when catching up, like `every N weeks on <weekdays>` counts weeks (D2).
- Both engines (Go and TypeScript), the shared vectors, the habit schedule, the "missed occurrence" lookup and the words in all 13 catalogues.
- CalDAV serves and reads it as `FREQ=MONTHLY;INTERVAL=N` with `BYDAY` (and `BYSETPOS`), so the Microsoft To Do import of a `relativeMonthly` rule with an interval also works.
- 1.0 devices show it as text; no 1.0 rule gives the same dates.

Out of scope: weekend days and "day" as ordinal targets (`every last weekend day`), a month picker for yearly rules, new controls in the Repeat dialog (it takes the typed rule with its preview), several ordinals in one rule, quick add's natural phrases for it.

Roadmap: none; a small addition to `recurring-tasks`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `recurring-tasks`: a weekday of the month every N months.

## Impact

- `internal/recurrence` (grammar, next, first, latest, scheduled, RRULE), `internal/recurrence/recurrence10` and `web/src/lib/testdata/check10.ts` (1.0 checks), `web/src/lib/recurrence.ts`, `habits.ts`, `recurrenceWords.ts`, the locales. No op field, migration, route or setting: the rule is the existing string field.
- Docs: `docs/recurrence.md`, `docs/repeat-rules.md`, `docs/caldav.md`.
