## 1. Parser

- [x] 1.1 `web/src/lib/nlp/parse.ts`: `dayStart` in `ParseContext`; `lineDue` counts from tomorrow when a time without a date, own date or start phrase is past on the logical today; verified by `npx vitest run src/lib/nlp`
- [x] 1.2 `internal/quickadd/parse.go`: `Context.DayStart` and `parser.today`, the same rule; verified by `go test ./internal/quickadd`
- [x] 1.3 Shared vectors: the three cases whose time was past at 10:00 move to the next day; new cases for each rule, the boundary and the day start, run by `vectors.test.ts` and `TestSharedVectors`

## 2. Callers

- [x] 2.1 `parseClock()` in `web/src/lib/dates.ts`, used by `QuickAdd.tsx`, `TitleField.tsx`, `palette/addFromBar.ts` and `lib/noteTasks.ts`; verified by `npm run typecheck` and `npm run lint`
- [x] 2.2 Routines pass their day start and `rollPastTime` false, on the server (`internal/rules/routine_more.go`) and in device runs (`web/src/lib/rules/run/more.ts`); use case 47 (a late run) in `web/src/lib/rules/usecases.json`; verified by `go test ./internal/rules` and `npx vitest run src/lib/rules`
- [x] 2.3 A deadline of today keeps the due date; a time between midnight and now before the day start goes to the first day it is still ahead; shared vectors for both

## 3. Tests and docs

- [x] 3.1 `web/src/lib/nlp/pastTime.test.ts`: each rule, exactly now and one minute past, the day start, and a zone other than UTC through `parseClock`; `src/app/parseChips.test.ts`: the due chip reads Tomorrow
- [x] 3.2 Quick add, routines and API (`now` of quick-add/parse) docs and a changelog fragment; `make docs`, `make docs-check`, `make openspec-validate`
