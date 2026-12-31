## 1. Parsing

- [x] 1.1 `projectWords` and `labelWords` in every bundled vocabulary and in `internal/quickadd/vocab.json`. Verify: `cd web && npx vitest run src/lib/nlp/vocab.test.ts`.
- [x] 1.2 The web parser reads a spoken project or label after the last title word, with the account's labels in the context. Verify: `cd web && npx vitest run src/lib/nlp`, the "Spoken attributes" vectors.
- [x] 1.3 The server's parser gives the same result, with the account's labels. Verify: `go test ./internal/quickadd/... ./internal/email ./internal/httpapi -run Quick`.

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Added/quick-add-spoken-tokens.md`, quick-add guide. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `cd web && npm test`, `go test ./...`.
