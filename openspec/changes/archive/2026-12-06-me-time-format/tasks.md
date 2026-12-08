## 1. API

- [x] 1.1 `internal/httpapi/auth_handlers.go`: `time_format` in the `/api/v1/me` answer, `"system"` by default; verified by `TestMeTimeFormat` in `internal/httpapi/me_time_format_test.go` (`go test ./internal/httpapi`)
- [x] 1.2 `testdata/v1_surface.json` records the field; verified by `go test ./internal/httpapi -run TestV1SurfaceIsAdditive`

## 2. Docs

- [x] 2.1 `docs/api.md`: the field in the `/api/v1/me` row, and a changelog fragment; verified by `make docs-check` and `make openspec-validate`
