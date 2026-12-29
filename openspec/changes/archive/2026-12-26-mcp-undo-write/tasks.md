## 1. Write ids

- [x] 1.1 Answer `write_id` on agent write results and add the read-only op-log queries `WriteOps` and `FieldOps`. Verified by `go test ./internal/agenttools ./internal/sync`.

## 2. The tool

- [x] 2.1 Add `undo_write` with preview, conflict checks, creation to the Trash, the 7-day window, the own-token and kept-away refusals. Verified by `TestUndoWrite` in `go test ./internal/mcp`.
- [x] 2.2 Leave it out of the in-app assistant, update the tool lists, goldens and v1 surface, document it in `docs/mcp.md`, add the changelog fragment and run `go test ./...` and `make docs-check`.
