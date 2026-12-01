## 1. Parser

- [x] 1.1 `web/src/lib/nlp/parse.ts`: `dayStart` in `ParseContext`; `lineDue` counts from tomorrow when a time without a date, own date or start phrase is past on the logical today; verified by `npx vitest run src/lib/nlp`
- [x] 1.2 `internal/quickadd/parse.go`: `Context.DayStart` and `parser.today`, the same rule; verified by `go test ./internal/quickadd`
- [x] 1.3 Shared vectors: the three cases whose time was past at 10:00 move to the next day; new cases for each rule, the boundary and the day start, run by `vectors.test.ts` and `TestSharedVectors`

## 2. Callers

- [x] 2.1 `parseClock()` in `web/src/lib/dates.ts`, used by `QuickAdd.tsx`, `TitleField.tsx`, `palette/addFromBar.ts` and `lib/noteTasks.ts`; verified by `npm run typecheck` and `npm run lint`
- [x] 2.2 Routines pass their day start (`internal/rules/routine_more.go`); verified by `go test ./internal/rules`

## 3. Tests and docs

- [x] 3.1 `web/src/lib/nlp/pastTime.test.ts`: each rule, exactly now and one minute past, the day start, and a zone other than UTC through `parseClock`; `src/app/parseChips.test.ts`: the due chip reads Tomorrow
- [x] 3.2 Quick add docs page and a changelog fragment; `make docs`, `make docs-check`, `make openspec-validate`
