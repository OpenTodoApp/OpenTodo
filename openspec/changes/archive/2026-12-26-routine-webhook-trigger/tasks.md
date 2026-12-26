## 1. Server

- [x] 1.1 Trigger kind `webhook` with output `date` — `go test ./internal/ruleval ./internal/rules`
- [x] 1.2 Migration `routine_hooks` and the store (make, replace, remove, resolve) — `go test ./internal/rules`
- [x] 1.3 Routes: `GET`/`POST`/`DELETE /api/v1/rules/{id}/hook` and public `POST /api/v1/hooks/{secret}`, limits, audit, demo — `go test ./internal/httpapi`
- [x] 1.4 Agent tools and assistant trigger descriptions — golden files, `go test ./internal/agenttools ./internal/assistant`

## 2. Web

- [x] 2.1 Trigger in types, summary, labels and the device planner; source `webhook` in the history — `npm test`
- [x] 2.2 The address in the When card's details — `npx vitest run src/app/routines`, `make shots` at 1280 and 390 px light and dark

## 3. Records

- [x] 3.1 `docs/routines.md` and `docs/habits.md`, changelog fragment `changelog.d/Added/routine-webhook-trigger.md` — `make docs`, `make docs-check`
- [x] 3.2 Security review of the diff, findings fixed — PR "Security" section
