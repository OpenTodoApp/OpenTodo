# Tasks

## 1. Server and terminal

- [x] 1.1 `person` in the link grammar, Go and TypeScript, with vectors. Verify: `go test ./internal/notelinks`, `npx vitest run src/lib/noteLinkGrammar.test.ts`.
- [x] 1.2 `links` and `linked_from` with a person: allowed, not allowed, hidden, deleted. Verify: `go test ./internal/agenttools`.
- [x] 1.3 `ot people notes` and people in `ot notes links`, plain and encrypted. Verify: `go test ./internal/cli`.

## 2. Client

- [x] 2.1 Resolution, picker, address and index with people on and off. Verify: `npx vitest run src/lib/noteLinks.test.ts src/lib/linkPicker.test.ts`.
- [x] 2.2 The link in the editor and in rendered notes, and a person's page. Verify: `npx vitest run src/app/people`, `make shots`.

## 3. Close

- [x] 3.1 `docs/note-links.md`, `people.md`, `cli.md`, `mcp.md`, `api.md`; translations; changelog. Verify: `make docs-check`, `make i18n-check`.
- [x] 3.2 Security review of the diff with its findings fixed; independent look at the screens; `make bundle-budget`; CI green.
