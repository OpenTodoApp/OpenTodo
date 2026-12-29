# Proposal

## Why

A Fastmail user wants their private calendar next to their tasks with a **read-only** app password, and without exposing it as an iCalendar address ([#3049](https://github.com/OpenTodoApp/OpenTodo/issues/3049), after #3043 and #3044). Calendar sync always needs a calendar to write tasks into, so a read-only password stops with "write refused", and Other calendars only subscribe to an address. The maintainer chose "Write tasks into: None" in Calendar sync (Factory OT-1461, change OT-1474).

## What Changes

- **Write tasks into: None.** A connection can write tasks into no calendar. It then only shows the calendars chosen under **Also show in Day and Week**, writes no task as an event, and never sends a request that changes the account, so a read-only app password is enough. Its card reads **Only shows calendars**.
- **The API.** `PATCH /api/v1/calendar-sync/connections/{id}` takes `read_only: true`; every connection answer carries `read_only`. Choosing a `target` ends it; both in one request, or `edit_events: true` while read-only, is `400 invalid_input`.
- **Nothing is written, twice over.** The cycle of a read-only connection only refreshes the shown calendars, and its CalDAV and Graph clients refuse every method but GET, HEAD, OPTIONS, PROPFIND and REPORT before sending. "Edit events in OpenTodo" stays off.

Not **BREAKING**: a new optional request and response field, one side table, no op field, no mandatory environment variable, no dependency. An older binary reads a read-only connection as one that has not chosen a calendar and contacts nothing.

Out of scope: CalDAV credentials under Other calendars (the other option of #3049, not chosen); read-only Google or Microsoft sign-ins, which still ask for the calendar permission they ask for today; removing events written before None was chosen.

Roadmap: none (a user ask; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `calendar-sync`: a new requirement "Read-only connection".

## Impact

- Server: `internal/calsync` (`Connection.ReadOnly`, `Patch.ReadOnly`, the store, a read-only cycle, `DAV.ReadOnly` and `Graph.ReadOnly`), `internal/httpapi/calsync_handlers.go` (the patch), migration `0091_calsync_read_only.sql` (a side table).
- Web: `CalendarSyncDialogs.tsx` (None first in Write tasks into; the task options hidden with it), `CalendarSyncPanel.tsx` (the card line), `types.ts`, two strings in every catalogue.
- Docs: `docs/calendar-sync.md` ("Only show calendars"), `docs/other-calendars.md`, `docs/api.md`, `docs/openapi.json`; the v1 surface snapshot grows by `read_only`.
