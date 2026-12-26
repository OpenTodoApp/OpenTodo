# Tasks

## 1. Design

- [x] 1.1 Workbench proposal `Proposals/multiple-assignees` (A, B, C) and `make proposal-shots NAME=multiple-assignees`; the maintainer chooses. Verify: shots at 1280 and 390, light and dark; `proposals.test.ts` passes.

## 2. Data and server

- [x] 2.1 `task.co_assignees` in `Schema` (`internal/sync/ops.go`), regenerate the op schema. Verify: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/sync/...`.
- [x] 2.2 Membership check at receipt and departure repair. Verify: `internal/sync` tests for a non-member, duplicates, a co-assignee leaving and the first person leaving.
- [x] 2.3 Shared "is assigned" helper in Go and TypeScript with vectors; move personal views, filters, rules conditions, notifications, `today_summary` to it. Verify: `go test ./...`, `npm test`.
- [x] 2.4 REST, CLI and MCP accept and return the people. Verify: `internal/httpapi` and `internal/agenttools` tests, route matrix unchanged.

## 3. Client

- [x] 3.1 Build the chosen picker, row and Who line. Verify: `npm test`, `npm run build`, `make shots` at 1280 and 390 in light and dark.
- [x] 3.2 Docs, changelog fragment, `make docs`. Verify: `make docs-check`, `make check`.
- [ ] 3.3 Before and after shots of the row, the picker and the Who line at 1280 and 390 px, light and dark, in the pull request; then archive the change. Verify: the shots attached, `make repo-check`.
