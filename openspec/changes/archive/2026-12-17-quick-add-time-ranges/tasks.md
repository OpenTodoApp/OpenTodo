# Tasks

- [x] 1.1 `rangeAt` in `web/src/lib/nlp/dates.ts` and `internal/quickadd/dates.go`, the estimate in `parse.ts` and `parse.go`. Verify: fourteen shared vectors in `quickadd.vectors.json` (each form, spaces and pm words, `11-1pm`, `12-1pm`, an explicit estimate, German, past midnight, `3-4 tomatoes`, a number before a range, a day-first dashed date), the chip test in `nlp.test.ts` and `TestTimeRangeMarks`; `npx vitest run src/lib/nlp` in web/ and `go test ./internal/quickadd/`.
- [x] 1.2 `docs/quick-add.md` and `changelog.d/Added/quick-add-time-ranges.md`. Verify: `make docs-check`.
- [x] 1.3 `make openspec-validate`, `make web-lint`, `gofmt` and `go vet ./internal/quickadd/`.
