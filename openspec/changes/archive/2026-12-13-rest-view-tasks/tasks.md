# Tasks

- [x] 1.1 `rules.ViewTasks`: the view's query over its workspace with the routines' filter context, `show_completed`, archived projects and graduated habits out; `go test ./internal/rules`.
- [x] 1.2 The view's sort (due, priority, manual order, created, title, deadline, urgency, field) with the app's ties; `go test ./internal/httpapi -run TestViewTasks`.
- [x] 1.3 `GET /api/v1/views/{id}/tasks` registered with the signed-in policy, refusals 404, 400, 409; `go test ./internal/httpapi -run 'TestViewTasks|Policy|Route|Demo'`.
- [x] 1.4 A project's `position` through PATCH pinned by a test; `go test ./internal/httpapi -run TestProjectPositionPatch`.
- [x] 1.5 docs/api.md, OpenAPI (`UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`), v1 surface, changelog; `make docs`, `make docs-check`.
