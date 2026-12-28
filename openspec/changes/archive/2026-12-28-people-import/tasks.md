# Tasks

## 1. Ties

- [x] 1.1 The new kinds in Go and TypeScript against the shared vectors. Verify: `go test ./internal/persons ./internal/agenttools ./internal/cli`, `npx vitest run src/lib/ties.test.ts`.

## 2. Import

- [x] 2.1 Reading the file: every row of D1, wrong types, limits. Verify: `npx vitest run src/lib/peopleFile.test.ts`.
- [x] 2.2 Writing it: circles, ties, tasks, undo, twice the same file. Verify: the same.
- [x] 2.3 The dialog. Verify: `npx vitest run src/app/people`, `make shots`.

## 3. Close

- [x] 3.1 `docs/people.md`, `api.md`, `mcp.md`; translations; changelog. Verify: `make docs-check`, `make i18n-check`.
- [x] 3.2 Security review of the diff with its findings fixed; independent look at the screens; `make bundle-budget`; CI green.
