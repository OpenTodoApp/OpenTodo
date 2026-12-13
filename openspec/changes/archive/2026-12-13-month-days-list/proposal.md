# Proposal

## Why

A repeat rule on a day of the month takes one day (`every 15th`). Someone who pays something on the 1st and the 10th needs two tasks today (GitHub issue #2642). Calendars say this with one RRULE (`BYMONTHDAY=1,10`), which OpenTodo keeps as client data instead of reading.

## What Changes

- **Several days of the month in one rule.** `every 1st, 10th`, `every 10th and 1st`, `every 1st, 15th, and 30th` are accepted, with the same separators as weekday names, and stored in ascending order without repeats: `every 1st, 10th`. Each day is clamped to the month's last day like a single day; two days that fall on the same date count once. Ends work as before (`until`, `for N times`); `after completion` is refused as for a single day.
- **Both engines, one set of vectors.** The Go and TypeScript engines parse, store and step the rule identically, checked by new cases in `recurrence.vectors.json` (parse, next, first, preview, latest). The habit schedule (`Scheduled` / `scheduled`) knows every day of the list.
- **Calendars.** The rule is served as `FREQ=MONTHLY;BYMONTHDAY=1,10`, and that RRULE is read back as the rule. A list with `-1`, a day outside 1 to 31 or an interval above one is still kept as client data.
- **Words.** The rule reads "Every month on days 1 and 10" in the interface language (one new message, in every language).
- **The Repeat field and Custom…** accept it as typed, with the preview of the next dates. No new control.

Not **BREAKING**: the rule is a string field and the single-day form is unchanged. A 1.0 device cannot read the new form (no 1.0 rule gives the same dates): it shows it as text, like `every 2 weeks on saturday`. The 1.0 checks know the new form.

Out of scope: several days in quick add's natural-language phrases ("on the 1st and 10th of every month"), several ordinal weekdays (`every 1st, 3rd tuesday`), mixing `last day` into the list, a day picker in the editor.

Advances the ROADMAP area of recurring tasks (`recurring-tasks`).

## Capabilities

### Modified Capabilities

- `recurring-tasks`: "Rule grammar" gains several days of the month; "A rule reads in the interface language" gains their words.

## Impact

- Go: `internal/recurrence` (`recurrence.go`, `scheduled.go`, `rrule.go`, tests), `internal/recurrence/recurrence10/check.go`, `internal/habits` test.
- Web: `web/src/lib/recurrence.ts`, `habits.ts`, `recurrenceWords.ts`, `testdata/check10.ts`, `recurrence.vectors.json`, catalogues.
- Docs: `docs/recurrence.md`, `docs/repeat-rules.md`, `docs/caldav.md`; `changelog.d/Added/month-days-list.md`.
- No op field, route, setting or dependency; the stored rule is a string, so it works offline and converges by last-writer-wins like any rule.
