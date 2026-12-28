# Tasks

## 1. Server

- [x] 1.1 Guests parsed from iCalendar and Graph, bounded, carried to occurrences. Verify: `go test ./internal/calfeed ./internal/calsync`.
- [x] 1.2 Kept only for someone with People on, read in full once, deleted when off (D1). Verify: `go test ./internal/calfeed ./internal/calsync ./internal/store`.
- [x] 1.3 `guests` on the events route for the owner's own access only (D2), with 401, shared, token and People-off tests. Verify: `go test ./internal/httpapi -run Guests`.
- [x] 1.4 The rule of D3 in `internal/persons` over the shared vectors; `people` on `list_calendar_events` and meetings in `ot people show`. Verify: `go test ./internal/persons ./internal/agenttools ./internal/cli ./internal/mcp`.

## 2. Client

- [x] 2.1 The rule of D3 in `web/src/lib/persons.ts`. Verify: `npx vitest run src/lib/persons.test.ts`.
- [x] 2.2 People in an event's details and next meetings on the page. Verify: `npx vitest run src/app/people src/app/calendar`, `make shots`.

## 3. Close

- [x] 3.1 `docs/people.md`, `calendar-feeds.md`, `api.md`, `cli.md`, `mcp.md`; translations; changelog. Verify: `make docs-check`, `make i18n-check`.
- [x] 3.2 Security review of the diff, findings fixed; `make check`, `make bundle-budget`. Verify: both pass.
