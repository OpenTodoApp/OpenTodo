## 1. Parser

- [x] 1.1 `web/src/lib/nlp/dates.ts`: `inHoursAt` becomes `inTimeAt` and reads the minute unit, counting in minutes; verified by `npx vitest run src/lib/nlp`
- [x] 1.2 `internal/quickadd/dates.go`: the same; verified by `go test ./internal/quickadd`
- [x] 1.3 Shared vectors: `in 5 minutes`, `in 90 min`, minutes past midnight, `in 10 Minuten`, and hours past midnight keeping the minutes, run by `vectors.test.ts` and `TestSharedVectors`; they fail without 1.1 and 1.2

## 2. Docs

- [x] 2.1 `docs/quick-add.md`: `in 20 minutes` in the date table, and a changelog fragment; verified by `make docs-check` and `make openspec-validate`
