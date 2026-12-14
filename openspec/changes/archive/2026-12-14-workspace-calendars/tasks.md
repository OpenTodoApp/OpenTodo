# Tasks

- [x] 0.1 The maintainer chooses (proposal, "Decisions").
- [x] 1.1 Migration, store: list, events, create and update with a workspace and a reach. Verify: `go test ./internal/calfeed ./internal/store` for every scenario, with leaving, removal and a deleted workspace.
- [x] 1.2 Routes: `workspaceId`, `mine`, `url` only for the owner, `.Workspaces()`, errors. Verify: `go test ./internal/httpapi`, with a token limited to one of two workspaces, and the API surface and OpenAPI files.
- [x] 1.3 Members' devices refresh when sharing starts, ends or the calendar changes. Verify: a test on the event stream with two accounts.
- [x] 2.1 "Share with" in Settings, and calendars shared by others in the list. Verify: `npm test`, axe, `make shots` at 1280 and 390 px in light and dark.
- [x] 2.2 `docs/api.md`, the calendar and workspaces guides, `changelog.d/Added/workspace-calendars.md`. Verify: `make docs-check`.
- [x] 3.1 `make check`, part by part (no `make` here).
