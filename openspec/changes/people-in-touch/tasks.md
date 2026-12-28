# Tasks

## 1. Server

- [x] 1.1 New `person` fields and `circle` in the op schema, export, restore and encryption fields. Verify: `go test ./internal/sync ./internal/importer ./internal/e2ee`.
- [x] 1.2 The rules of D2 and birthdays from vCards. Verify: `go test ./internal/persons`.
- [x] 1.3 `/api/v1/circles` and a person's circles with 401, 403, 404 and 400 tests. Verify: `go test ./internal/httpapi -run 'Circle|Person|People'`.
- [x] 1.4 The people tools with a hidden person and a hidden circle. Verify: `go test ./internal/agenttools ./internal/mcp`.
- [x] 1.5 `ot people circles`, `circle`, `uncircle`, `heard`, `due` and the new flags. Verify: `go test ./internal/cli`.

## 2. Client

- [ ] 2.1 The same rules, birthdays from a file, and actions with undo. Verify: `npx vitest run src/lib/touch.test.ts src/lib/vcard.test.ts`.
- [ ] 2.2 A person's page and form, circles, and Today in the drawing chosen (D4). Verify: `npx vitest run src/app/people`, `make shots`.

## 3. Close

- [ ] 3.1 `docs/people.md`, `api.md`, `cli.md`, `mcp.md`; translations; changelog. Verify: `make docs-check`, `make i18n-check`.
- [ ] 3.2 Security review of the diff, a second review by a fresh agent, findings fixed; `make bundle-budget`; CI green.
