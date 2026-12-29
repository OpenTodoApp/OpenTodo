## 1. The tools

- [x] 1.1 Add `create_objective`, `update_objective` and `trash_objective` with the REST checks and the open limit. Verified by `TestObjectiveWriteTools` in `go test ./internal/mcp`.
- [x] 1.2 Add `create_frame`, `update_frame` and `trash_frame` with the REST checks, the live limit and a visible planning source. Verified by `TestFrameWriteTools` in `go test ./internal/mcp`.
- [x] 1.3 Add `create_slot`, `update_slot` and `trash_slot`, dating listed tasks and refusing a task the caller cannot date. Verified by `TestSlotWriteTools` in `go test ./internal/mcp`.
- [x] 1.4 Leave the nine tools out of the in-app assistant and out of workspace-limited tokens; check encrypted refusal and undo. Verified by `go test ./internal/assistant ./internal/agenttools ./internal/mcp`.

## 2. Docs and checks

- [x] 2.1 Update the tool goldens, `docs/mcp.md`, `docs/frames.md`, `docs/slots.md`, `docs/objectives.md`, add the changelog fragment, run `go test ./...`, `make docs` and `make docs-check`.
- [x] 2.2 Open the pull request, run a security review of the diff, fix its findings and merge when CI is green.
