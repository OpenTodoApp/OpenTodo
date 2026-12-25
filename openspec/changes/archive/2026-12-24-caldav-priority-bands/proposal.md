# Proposal

## Why

RFC 5545 section 3.8.1.9 names three bands for `PRIORITY`: 1 to 4 is high, 5 is medium, 6 to 9 is low. OpenTodo reads thirds instead (1–3, 4–6, 7–9), so a task a client calls high with `PRIORITY:4` becomes p2, and a low one with `PRIORITY:6` becomes p2 too. The Apple Reminders import already uses the RFC's bands.

## What Changes

- **Inbound `PRIORITY` over CalDAV and in an `.ics` file:** 1–4 becomes p1, 5 p2, 6–9 p3, and 0 or none p4. Only 4 and 6 read differently from today.

Out of scope: the outbound table (1, 5, 9, none) stays, so the four app levels keep their lossless round trip. Tasks already stored keep their priority.

ROADMAP: none (a correction).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `caldav-sync`: the inbound priority table of "Property mapping". `data-import` refers to that table and needs no change.

## Impact

- `internal/caldav/vtodo.go` (`ICalToAppPriority`, shared by CalDAV sync and the `ics` importer), its test, `docs/caldav.md`, `docs/import.md` and a changelog fragment. No op, route, setting, string or dependency.
