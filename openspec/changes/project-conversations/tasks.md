## 1. Data and server

- [ ] 1.1 Declare `comment.project_id` and the personal `conversation_read` record in `internal/sync/ops.go` `Schema`; `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`
- [ ] 1.2 Scope a message to its project's members in sync; `go test ./...` covers a member, a former member and a stranger
- [ ] 1.3 `GET /api/v1/projects/{id}/conversation` through `routes.handle` with the signed-in policy; tests for 200, 401 and 404 in `go test ./internal/httpapi`
- [ ] 1.4 Push category `conversations`, off by default; `go test ./...`

## 2. Web and apps

- [ ] 2.1 The conversation panel from the project header (menu on a phone), reusing the comment thread and composer; `npm test` covers offline writing and ordering
- [ ] 2.2 Make task from a message, with Undo and the link back; `npm test`
- [ ] 2.3 "n new" in the project only, hidden in quiet mode; `make shots` at 390 and 1280 px, light and dark

## 3. Docs

- [ ] 3.1 `docs/project-conversations.md`, the route in `docs/api.md`, changelog fragment `changelog.d/Added/project-conversations.md`; `make docs` and `make docs-check`
