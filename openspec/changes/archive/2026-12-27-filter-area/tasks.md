## 1. Grammar

- [x] 1.1 `area` keyword in the web parser and evaluator. Verify: `cd web && npx vitest run src/lib/filter`.
- [x] 1.2 The same in the server's parser and evaluator, shared vectors. Verify: `go test ./internal/filter`.

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Added/filter-area.md`, filters and flows guides. Verify: `make docs`, `make docs-check`, `make openspec-validate`.
