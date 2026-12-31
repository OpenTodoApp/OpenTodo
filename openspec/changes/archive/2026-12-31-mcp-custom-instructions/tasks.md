# Tasks

## 1. Server

- [x] 1.1 The column and its place in `agenttools.Access`; verify with `go test ./internal/store ./internal/agenttools`
- [x] 1.2 `initialize` adds the text after the fixed one; verify with `go test ./internal/mcp`
- [x] 1.3 `GET` and `PUT /api/v1/me/agent-access` carry `instructions`, with the length check, the audit event and the agent account's owner; verify with `go test ./internal/httpapi -run Instructions`

## 2. The app

- [x] 2.1 The field on the AI apps page with save bar, length error, offline state and the note for encrypted accounts; verify with vitest `aiInstructions.test.tsx`
- [x] 2.2 Settings search finds it; text in every shipped language; `make i18n-check`

## 3. Docs and checks

- [x] 3.1 Assistants, AI settings, API, OpenAPI description, threat model; `make docs`, `make docs-check`
- [x] 3.2 Changelog fragment; `make repo-check`
- [x] 3.3 Shots at 1280 and 390 px, light and dark, in the pull request
