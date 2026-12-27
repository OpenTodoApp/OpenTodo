## 1. Shared option sets

- [x] 1.1 Move the view option sets to `internal/viewopts` and use them in `internal/httpapi/views.go`. Verified by `go test ./internal/httpapi` (the views API tests unchanged).

## 2. The tools

- [x] 2.1 Add `list_views`, `create_view` and `update_view` with the REST checks. Verified by `TestViewTools` in `go test ./internal/mcp`.
- [x] 2.2 Leave `list_views` and `update_view` out of the in-app assistant and describe a new view in its review, translated in every locale. Verified by `go test ./internal/assistant` and `npm test` in web/.
- [x] 2.3 Update the tool lists, goldens and v1 surface, document the tools in `docs/mcp.md`, add the changelog fragment and run `go test ./...` and `make docs-check`.
