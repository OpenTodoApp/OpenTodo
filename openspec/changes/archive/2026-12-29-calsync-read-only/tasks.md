# Tasks

## 1. Server

- [x] 1.1 Store read-only per connection (migration 0091, `Connection.ReadOnly`, `Patch.ReadOnly`), its state and the patch rules of D2; verify `go test ./internal/calsync -run 'ReadOnly|TargetToReadOnly'`
- [x] 1.2 The read-only cycle (D3) and the client guard (D4); verify `TestReadOnlyConnectionOnlyReads` and `TestReadOnlyClientsRefuseWrites` count no writing request on the fake CalDAV and Graph servers
- [x] 1.3 Event edits stay off on a read-only connection; verify `TestTargetToReadOnly` and `TestCalendarConnectionReadOnly` (`go test ./internal/httpapi -run TestCalendarConnectionReadOnly`)
- [x] 1.4 Document `read_only` in `docs/api.md`, regenerate `docs/openapi.json` and the v1 surface snapshot; verify `go test ./internal/httpapi -run 'TestOpenAPIDescription|TestV1SurfaceIsAdditive'`

## 2. Web

- [x] 2.1 None in the Calendars dialog and the card line, with both strings in every catalogue; verify `cd web && npx vitest run src/app/calendarSyncSettings.test.tsx` and `make i18n-check`

## 3. Docs and checks

- [x] 3.1 "Only show calendars" in `docs/calendar-sync.md`, a pointer in `docs/other-calendars.md`, changelog fragment `changelog.d/Added/calsync-read-only.md`; verify `make docs-check`
- [x] 3.2 Run `make check`
