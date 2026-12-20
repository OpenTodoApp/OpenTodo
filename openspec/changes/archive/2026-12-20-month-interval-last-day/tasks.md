## 1. Grammar and calculators

- [x] 1.1 Go `parseMonthOn` reads `last day`; `kLastDay` takes a month interval (`monthPhased`, canonical form, RRULE both ways) (`go test ./internal/recurrence/...`, rrule_test)
- [x] 1.2 TypeScript `parseRule`, `canonicalOf`, `monthPhased` and habits' `scheduled` mirror it (shared vectors in `recurrence.vectors.json`; vitest `habits.test.ts`)
- [x] 1.3 The rule's words in every shipped catalog (vitest `recurrenceWords.test.ts`; `make i18n-check`)

## 2. Docs and checks

- [x] 2.1 `docs/recurrence.md`, `docs/repeat-rules.md`, `docs/caldav.md`
- [x] 2.2 `openspec validate --strict`, `make docs-check`
