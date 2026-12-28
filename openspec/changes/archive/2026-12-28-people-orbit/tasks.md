# Tasks

## 1. Server

- [x] 1.1 New `person` fields and `person_tie` in the op schema, export, restore and encryption fields. Verify: `go test ./internal/sync ./internal/importer ./internal/e2ee`.
- [x] 1.2 The rules of ties, once in Go and once in TypeScript against shared vectors. Verify: `go test ./internal/persons`, `npx vitest run src/lib/ties.test.ts`.
- [x] 1.3 `/api/v1/people/{id}/ties` with 401, 403, 404 and 400 tests. Verify: `go test ./internal/httpapi -run 'Tie|Person|People'`.
- [x] 1.4 The people tools with a hidden person at either end of a tie. Verify: `go test ./internal/agenttools ./internal/mcp`.
- [x] 1.5 `ot people tie`, `untie` and the new flags. Verify: `go test ./internal/cli`.

## 2. Client

- [x] 2.1 Where each face stands (D2), with 0, 1, 12 and 300 people. Verify: `npx vitest run src/lib/orbit.test.ts`.
- [x] 2.2 Orbit in the drawing chosen, places, a person's page and form (D5). Verify: `npx vitest run src/app/people`, `make shots`.

## 3. Close

- [x] 3.1 `docs/people.md`, `api.md`, `cli.md`, `mcp.md`; translations; changelog. Verify: `make docs-check`, `make i18n-check`.
- [x] 3.2 Security review of the diff, a second review by a fresh agent, findings fixed; `make bundle-budget`; CI green.
