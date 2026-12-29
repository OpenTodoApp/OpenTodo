# Tasks

## 1. Design

- [x] 1.1 Workbench proposal `Proposals/people`: a person's page (A, B, C), in a task, in a meeting. Verify: `make proposal-shots NAME=people`.
- [x] 1.2 The maintainer chooses the page; record it in D6 and `docs/design-decisions.md`. Verify: the row is there.

## 2. Data

- [x] 2.1 `person`, `person_link` and `user_prefs.people` in `internal/sync/ops.go`, personal scope, content fields marked. Verify: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/sync/... ./internal/e2ee/...`.
- [x] 2.2 Projections, export, restore and Dexie tables. Verify: `go test ./...`, `npm test` in `web/`.
- [x] 2.3 `/api/v1/people` routes with policy, 401, 400 and 404 tests. Verify: `go test ./internal/httpapi/...`.

## 3. Client

- [x] 3.1 `web/src/lib/persons.ts`: matching a name, the three groups, links that count. Verify: `npx vitest run src/lib/persons.test.ts`.
- [x] 3.2 The switch, the space, All people and the chosen page. Verify: `npm test` and `npm run build` in `web/`.
- [x] 3.3 Saved people in the assignee picker, with one Undo. Verify: `npx vitest run src/app/task-detail/`.
- [x] 3.4 vCard import on the device. Verify: `npx vitest run src/lib/vcard.test.ts`.

- [x] 3.5 The tasks with a person over REST, `ot people`, and the MCP tools behind "Let AI apps see my people" (D8). Verify: `go test ./internal/persons ./internal/agenttools ./internal/cli ./internal/httpapi`.

## 4. Close

- [x] 4.1 Measure 2,000 people: first sync, opening the space, the picker. Verify: the numbers in the pull request.
- [x] 4.2 `docs/people.md`, translations, changelog, `make docs`; delete the proposal file. Verify: `make docs-check`, `make i18n-check`.
- [x] 4.3 `make check` and `make bundle-budget`; security review of the sync and API diff. Verify: both pass, findings fixed.
