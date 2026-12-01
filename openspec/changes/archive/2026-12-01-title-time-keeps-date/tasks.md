## 1. Parser and plan

- [x] 1.1 `web/src/lib/nlp/parse.ts`: `ParseResult.dueTimeOnly`; verified by `npx vitest run src/lib/nlp`
- [x] 1.2 `web/src/lib/nlp/edit.ts`: `dueOnTaskDay` (kept date only after the logical today, zone kept through `dueFromView`), `onTaskDay`, `EditPlan.timeOnly`; `web/src/lib/nlp/edit.test.ts` covers a time alone with a later date, a past time with a future date, today and overdue tasks, the day start, a day word, `in 2 hours`, a recurrence, a deadline in the edit, no prior date and a zoned due under UTC
- [x] 1.3 A time alone is never counted past a deadline the line names, in `lineDue` and `internal/quickadd/parse.go`; a shared vector in `quickadd.vectors.json`; verified by `npx vitest run src/lib/nlp/vectors.test.ts` and `go test ./internal/quickadd`

## 2. Editors

- [x] 2.1 `web/src/app/titleEdit.ts` writes the kept date; `web/src/app/titleEdit.test.ts` runs each case through the op log, a repeating task included; verified by `npx vitest run src/app/titleEdit.test.ts`
- [x] 2.2 `TitleField` takes the stored due for its chip, passed by the task panel, the inline editor and Triage; `web/src/app/titleField.test.tsx` checks the chip shows the kept date; verified by `npm run typecheck` and `npm run lint`

## 3. Docs

- [x] 3.1 `docs/quick-add.md` and a changelog fragment; `make docs-check`, `make openspec-validate`
