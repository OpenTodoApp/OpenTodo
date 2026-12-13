## 1. Engines

- [x] 1.1 Go: grammar, canonical form, next, first, latest, scheduled and RRULE (`go test ./internal/recurrence/...`)
- [x] 1.2 TypeScript twin, habit schedule and the shared vectors (`npx vitest run src/lib/recurrence src/lib/habits src/lib/recurrenceCompatible.test.ts`)
- [x] 1.3 1.0 checks accept the form (`recurrence10/check.go`, `testdata/check10.ts`); the Microsoft To Do import reads `relativeMonthly` with an interval (`go test ./internal/importer`)

## 2. Words and docs

- [x] 2.1 Two messages in all catalogues (`npx vitest run src/lib/recurrenceWords.test.ts`, `node scripts/i18n-check.mjs`)
- [x] 2.2 `docs/recurrence.md`, `docs/repeat-rules.md`, `docs/caldav.md` (`make docs-check`)
