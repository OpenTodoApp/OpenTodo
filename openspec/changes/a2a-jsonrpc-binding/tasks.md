# Tasks

## 1. JSON-RPC binding

- [x] 1.1 Add JSON-RPC interface selection and client operations while retaining HTTP+JSON preference; verify with `go test ./internal/a2a/... -count=1` including JSON-RPC-only card, method, header, error and worker-flow tests.
- [x] 1.2 Persist the selected connection binding with an HTTP+JSON compatibility default using the idempotent late-column path; verify with `go test ./internal/store -run 'TestMigrationA2ADispatch|TestMigrationsIdempotent' -count=1` including migration compatibility.

## 2. Documentation and release note

- [x] 2.1 Update A2A, API, architecture and package documentation; regenerate OpenAPI and verify with `go test ./internal/httpapi -run TestOpenAPIDescription -count=1`.
- [x] 2.2 Add `changelog.d/Added/a2a-jsonrpc-binding.md`; verify with `git diff --check` and `openspec validate a2a-jsonrpc-binding --strict`.

## 3. Repository checks

- [ ] 3.1 Run `make docs` and `make docs-check`.
- [ ] 3.2 Run `make check`.
