# Tasks

- [x] 1.1 Go engine: a day mask on `kMonthDay`, the list parsed like weekday names, the canonical form in order, the next day after a date in its month (`firstAfter`), `Scheduled` on every day. Verify: `go test ./internal/recurrence/... ./internal/habits` with the new vectors and `TestScheduled` cases.
- [x] 1.2 TypeScript engine: `monthDays` on the `monthDay` rule, the same parse, canonical form and stepping; `scheduled` in `habits.ts`. Verify: `npx vitest run src/lib/recurrence src/lib/habits src/lib/recurring.test.ts` with the shared vectors.
- [x] 1.3 RRULE: `BYMONTHDAY=1,10` both ways, a list with `-1`, a day out of range or an interval refused. Verify: `TestRRULERoundTrip`, `TestFromRRULEClientSpellings`.
- [x] 1.4 The 1.0 checks (`recurrence10/check.go`, `testdata/check10.ts`) accept the new form. Verify: `go test ./internal/recurrence/recurrence10`, `npx vitest run src/lib/recurrenceCompatible.test.ts`.
- [x] 1.5 Words: "Every month on days {days}" in every catalogue. Verify: `recurrenceWords.test.ts`, `node scripts/i18n-check.mjs`.
- [x] 1.6 Docs (`recurrence.md`, `repeat-rules.md`, `caldav.md`), changelog fragment, `make docs`. Verify: `make docs-check`.
