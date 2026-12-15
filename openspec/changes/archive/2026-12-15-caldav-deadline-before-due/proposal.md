# Proposal

## Why

A task whose due date moved past its deadline (the ordinary "remind me tomorrow" path) is served with `DUE` = the deadline before `DTSTART` = the due date. RFC 5545 forbids that, and Android's task provider rejects the VTODO, so DAVx⁵ stops syncing the whole collection (#2984).

## What Changes

- A deadline that would put `DUE` before `DTSTART` (a deadline on an earlier day than the due date, or on the day of a due time) is not served: the task is served with `DTSTART` equal to `DUE`, the due date, as a recurring task is. Sent back, that pair writes the due date only, so the deadline is kept.
- That `DTSTART` is the server's and is not stored as client data.

Unchanged: tasks whose deadline is on or after the due date; the deadline itself, which stays on the task and in the app. Moving the deadline with the due date is out of scope. No new op field, route, setting or dependency.

Roadmap: none; fixes GitHub issue #2984.

## Capabilities

### Modified Capabilities

- `caldav-sync`: a deadline before the due date is not served.

## Impact

- `internal/caldav/vtodo.go`, `internal/httpapi/davroutes/write.go`, `docs/caldav.md` and tests.
