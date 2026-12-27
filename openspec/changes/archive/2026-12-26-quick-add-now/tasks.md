## 1. Parsing

- [x] 1.1 `nowWords` in every bundled vocabulary and in `internal/quickadd/vocab.json`. Verify: `cd web && npx vitest run src/lib/nlp/vocab.test.ts`.
- [x] 1.2 The web parser reads a now word as the last title word. Verify: `cd web && npx vitest run src/lib/nlp`, the "Now at the end of a line" vectors.
- [x] 1.3 The server's parser gives the same result. Verify: `go test ./internal/quickadd`.

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Added/quick-add-now.md`, quick-add guide. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `cd web && npm test`, `go test ./...`.
