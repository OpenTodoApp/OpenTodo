## 1. Shared feed page

- [x] 1.1 Move the feed page and filter to `internal/sync` (`FeedPage`, `FeedFilter`) and add `ActivityReader`; the activity routes call them. Verified by `go test ./internal/httpapi ./internal/sync` (feed cost and workspace activity tests unchanged).

## 2. The tool

- [x] 2.1 Add `list_activity` with its filters, kept-away and author checks, untrusted values and paging. Verified by `TestListActivity` in `go test ./internal/mcp`.
- [x] 2.2 Update the tool lists, goldens and v1 surface; the disclosure maps it to task titles. Verified by `go test ./internal/agenttools ./internal/mcp ./internal/httpapi`.
- [x] 2.3 Document it in `docs/mcp.md`, add the changelog fragment and run `go test ./...` and `make docs-check`.
