# Tasks

## 0. Language review

- [x] 0.1 A Russian speaker reviews every vocabulary phrase and the examples in
  the user guide; name the reviewer in the pull request before this change is
  ready to merge.

## 1. Vocabulary

- [x] 1.1 Add `web/src/lib/nlp/vocab/ru.ts` and register `ru`, covering relative
  dates, weekdays, months, times, recurrence, reminders, deadlines, day parts
  and time sectors; verify `cd web && npm test && npm run build` and
  `go test ./...`.
- [x] 1.2 Add shared vectors for the Russian forms and ambiguous-title cases;
  verify `cd web && npx vitest run src/lib/nlp/vectors.test.ts` and
  `go test ./internal/quickadd/ -run 'Vocabulary|Languages|Vectors'`.
- [x] 1.3 Generate `internal/quickadd/vocab.json` and
  `internal/importer/nlpvocab.json`; verify their stale-file tests pass.

## 2. Documentation and verification

- [x] 2.1 Document Russian examples and language support in `docs/quick-add.md`
  and `docs/language.md`; run `make docs` and `make docs-check`.
- [x] 2.2 Add `changelog.d/Added/russian-quick-add.md`; run
  `make openspec-validate` and `make repo-check`.
- [x] 2.3 Run `make check`, measure the bundle and binary size deltas, and record
  the results in the pull request.
