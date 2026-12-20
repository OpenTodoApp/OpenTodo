## 1. Server

- [x] 1.1 An `http(s)` VTODO `URL` becomes the origin of a task without one, served back unchanged; other origins and schemes untouched (`go test ./internal/httpapi -run TestCaldavURLAppLinkOrigin`)

## 2. Docs

- [x] 2.1 `docs/caldav.md` says a `URL` becomes the origin; ROADMAP row; changelog fragment `changelog.d/Fixed/caldav-web-url.md`; `make docs`

## 3. Check

- [x] 3.1 `go test ./internal/httpapi/... ./internal/caldav/...`, `make openspec-validate`
