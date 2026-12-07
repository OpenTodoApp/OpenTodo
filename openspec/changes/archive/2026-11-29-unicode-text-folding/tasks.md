## 1. Specs

- [x] 1.1 Deltas for `standalone-notes` "One search grammar for scripts and assistants" (every script) and `data-import` "Todoist dates" (accented Polish and Turkish dates). Verified by `make openspec-validate`.

## 2. Fold

- [x] 2.1 Failing vectors first: Polish and Turkish rows in `internal/importer/testdata/todoist_dates.json` and `TestTodoistWeekdayFolded`. Verified by `go test ./internal/importer` failing on main.
- [x] 2.2 `textutil.Fold` and `textutil.FoldWord` on `golang.org/x/text/unicode/norm`; `internal/notesearch/fold.go`, the quick-add `fold` table and the Todoist `diacritics` replacer deleted. Verified by `go test ./internal/textutil ./internal/notesearch ./internal/quickadd ./internal/importer ./internal/reuse`.
- [x] 2.3 Shared vectors: new scripts in `internal/notesearch/testdata/vectors.json`, word vectors in `internal/textutil/testdata/fold.vectors.json` read by `web/src/lib/nlp/vocab.test.ts`, listed in `docs/contracts.md`. Verified by `npx vitest run src/lib/noteSearch.test.ts src/lib/nlp/vocab.test.ts` and `make repo-check`.

## 3. Check

- [x] 3.1 `gofmt`, `go vet ./...`, the touched suites, the `v1_surface` test unchanged, `go mod tidy`, `make openspec-validate`, `make docs`, `make docs-check`.
