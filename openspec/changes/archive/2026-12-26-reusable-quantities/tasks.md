## 1. Matching

- [x] 1.1 `splitQuantity`, `itemKey`, `retitle`, `withTypedQuantity` in `web/src/lib/reusable.ts` and `SplitQuantity`, `ItemKey`, `Retitle`, `WithTypedQuantity` in `internal/reuse`; `findMatch` and `reopenableItems` match on the item key (verified by the `quantity`, `retitle` and match vectors in `reusable.test.ts` and `reuse_test.go`, `npm test`, `go test ./internal/reuse`)

## 2. Adding

- [x] 2.1 Quick add and a pasted list retitle the matched item; an open item with a new quantity gets "Changed to {title}" with Undo (`quickAdd.reusable.test.tsx`)
- [x] 2.2 Suggestions listed by name, a typed quantity kept on the pick (`reusableSuggest.test.tsx`)
- [x] 2.3 The API's reuse create and the MCP `create_tasks` tool retitle the same way (`TestReuseRESTQuantity`, `TestReusableListTools`, `go test ./...`)

## 3. Wrap-up

- [x] 3.1 The message in every catalog (`make i18n-check`); docs `reusable-list-quantities.md` (new), `reusable-lists.md`, `mcp.md`, `cli.md` (`make docs-check`); changelog fragment
- [x] 3.2 `make check`, `npm run build` in web/
