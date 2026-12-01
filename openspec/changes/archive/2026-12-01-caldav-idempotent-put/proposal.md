# Proposal

## Why

A user with iOS Reminders and Planify connected saw the web app sync about once a second (#1941). A sync runs only when changes reach the server, and the only writer was CalDAV: a calendar app that writes back a task it did not change could still produce operations. Two cases did:

- **An alarm without the served UID.** An app that drops alarm UIDs, or gives each saved alarm a UID of its own, made the server tombstone the reminder and create an equal one under a new id: nine operations per write, a new UID served, the delivery and dismissal of the reminder reset.
- **Client data in another order.** `ical_extra` was compared as a string, so an app that writes its own X- properties, URL or unmapped alarms in another order rewrote it.

Each such write moved the ETag and the CTag, so the other app fetched the task and wrote it back in its own form, and the two kept the task bouncing. Measured with two simulated apps: 190 operations for 10 writes that changed nothing.

## What Changes

- A VALARM whose UID matches no served reminder (or one an earlier alarm of the write took), but whose kind and trigger equal a served reminder that no other alarm of the write claims, is that reminder: nothing is written. An absolute alarm takes a reminder in its minute, else the closest within a minute.
- `ical_extra` is compared as a set of properties and components, ignoring the UIDs of alarms kept there: the same client data in another order, or a kept alarm under a new UID, writes nothing, and the stored text stays.
- A real change still writes as before: a changed trigger without a UID replaces the reminder, changed client data is stored, and every mapped field is still compared field by field.

Out of scope: what makes a calendar app write back a task it did not change; DTSTAMP, LAST-MODIFIED and SEQUENCE, which were already ignored.

Advances no ROADMAP item; it answers #1941.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `caldav-sync`: Writes become operations (a write that changes nothing writes nothing, whatever its order and stamps); Alarms as reminders (an unnamed alarm equal to a served reminder is that reminder).

## Impact

- `internal/httpapi/davroutes/alarms.go`, `internal/httpapi/davroutes/write.go`, `internal/caldav/vtodo.go`, `docs/caldav.md`
- Tests: `internal/httpapi/caldav_pingpong_test.go`, `internal/caldav/extra_test.go`
- No op schema, API or data model change; fewer operations from CalDAV writes.
