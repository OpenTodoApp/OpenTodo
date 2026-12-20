## 1. Parser

- [x] 1.1 `startOnWords` in every vocabulary; `internal/quickadd/vocab.json` regenerated (`npx vitest run src/lib/nlp/vocab.test.ts`)
- [x] 1.2 `matchStartAt` and the start in `parse()` (`startDate`, `startTime`, a `start` chip, no parking) in `web/src/lib/nlp` and `internal/quickadd` (`npm test`, `go test ./internal/quickadd`)

## 2. Where the start goes

- [x] 2.1 `toTaskInput`, `editPlan` and `planTask` write `start` and `start_time`; the three list-default helpers drop the view's due date for a start without one (`quickadd.test.ts`)
- [x] 2.2 The chip ("Starts {date}") and the Add mode's Start row (`npm run build`)
- [x] 2.3 The parse route's fields and chip, `ot add --natural` and routine lines set the start (`go test ./internal/httpapi -run TestQuickAddParse`, `go test ./internal/cli -run TestAddNatural`)

## 3. Tests

- [x] 3.1 Shared vectors compare the start when a case states it; a case for every scenario (both runners pass)
- [x] 3.2 Unit tests in `nlp.test.ts` (chip, dismissal, languages, rules unchanged)

## 4. Docs

- [x] 4.1 `docs/quick-add.md` explains the start words (`make docs-check`)
- [x] 4.2 Changelog fragment `changelog.d/Added/quick-add-start.md`
