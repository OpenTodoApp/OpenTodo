# Tasks

## 1. Server

- [x] 1.1 `moment` in the op schema, export, restore and encryption fields. Verify: `go test ./internal/sync ./internal/importer ./internal/e2ee`.
- [x] 1.2 `/api/v1/moments` with 401, 403, 404 and 400 tests. Verify: `go test ./internal/httpapi -run Moment`.
- [x] 1.3 `list_moments`, `create_moment` and `undo_write` with a hidden person. Verify: `go test ./internal/agenttools ./internal/mcp`.
- [x] 1.4 `ot people diary`, `moment` and `forget`. Verify: `go test ./internal/cli`.

## 2. Client

- [x] 2.1 Order, months and other years in `web/src/lib/moments.ts`; actions with undo. Verify: `npx vitest run src/lib/moments.test.ts`.
- [ ] 2.2 The diary, a person's story and the form, in the drawing chosen (D4). Verify: `npx vitest run src/app/people`, `make shots`.

## 3. Close

- [x] 3.1 `docs/people.md`, `api.md`, `cli.md`, `mcp.md`; translations; changelog. Verify: `make docs-check`, `make i18n-check`.
- [ ] 3.2 Security review of the diff, findings fixed; `make check`, `make bundle-budget`. Verify: both pass.
