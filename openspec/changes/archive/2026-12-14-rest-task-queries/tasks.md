## Implementation

- [x] 1.1 Test workspace inheritance, dependencies, sequential work and token limits with `go test ./internal/httpapi -run TestTaskQuery`.
- [x] 1.2 Verify saved and unsaved results, errors and route policies with `go test ./internal/httpapi -run 'TestTaskQuery|TestViewTasks|TestRouteMatrix'`.
- [x] 1.3 Record the OpenAPI and v1 surface changes and verify with `go test ./...`.
- [x] 1.4 Update docs and changelog, run `make check`, archive and run `make docs`, `make docs-check` and `make openspec-validate`.
