## 1. API

- [x] 1.1 `internal/httpapi/auth_handlers.go`: `favourites` in the `/api/v1/me` answer, an empty list by default; verified by `TestMeFavourites` in `internal/httpapi/me_favourites_test.go` (`go test ./internal/httpapi`)
- [x] 1.2 A token limited to chosen workspaces does not get the field; verified by `TestMeFavourites`
- [x] 1.3 `testdata/v1_surface.json` and `docs/openapi.json` record the field; verified by `go test ./internal/httpapi -run 'TestV1SurfaceIsAdditive|TestOpenAPIDescription'`

## 2. Docs

- [x] 2.1 `docs/api.md`: the field in the `/api/v1/me` row, and a changelog fragment; verified by `make docs-check` and `make openspec-validate`
