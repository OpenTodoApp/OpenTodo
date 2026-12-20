## 1. Data

- [x] 1.1 `quick_queries` in `internal/sync/ops.go` (content), generated schema, E2EE content fields and the v1 surface (`go test ./internal/sync ./internal/e2ee ./internal/httpapi`)
- [x] 1.2 `quickQueries` reads a malformed value as none, leaves out incomplete entries and keeps unknown keys (`app/quickFilters.test.tsx`)

## 2. Menu

- [x] 2.1 Add filter… refuses an invalid query, saves a valid one through the op log, applies it, and lists it after the quick filters, checked; choosing it again clears it (`app/quickFilters.test.tsx`)
- [x] 2.2 Edit quick filters… edits a named query in place and removes another, both changes landing (`app/quickFilters.test.tsx`)

## 3. Check

- [x] 3.1 The touched vitest suites, `tsc`, eslint, `make i18n-check`, `make docs-check` and `openspec validate --all --strict`
