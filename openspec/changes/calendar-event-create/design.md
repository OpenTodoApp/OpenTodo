# Design

## Context

What the code does today, which the decisions below build on:

- **Event edits exist, creates do not.** `PATCH` and `DELETE /api/v1/calendar-sync/connections/{id}/events/{eventId}` and the undo (`internal/httpapi/calsync_events.go`) call `Worker.EditEvent`, `DeleteEvent` and `UndoEvent` (`internal/calsync/event_edit.go`). Each takes the connection's lock (`w.gate.Enter(ctx, InFlight, connID)`), checks the option, the calendar's capability, the lock and the `rev` (`resolve`), writes with `Worker.eventWriter` (`events.go`: `davEvents` for CalDAV and Google, `graphEvents` for Microsoft), swaps the cached row with `calfeed.Store.ReplaceManagedEvent` and wakes devices (`notify`). The `EventWriter` has `Update` and `Delete` only.
- **Capabilities.** `Calendar.Caps{Create, Update, Delete}` (`calsync.go`) comes from discovery (DAV `bind` gives create; Graph `canEdit`). `calendar-event-edits` served `create` "for the next phase and used by nothing here".
- **The cycle already creates events for tasks.** `cycle.write` (`cycle.go`) calls `tr.create`: CalDAV `PUT <calendar><task-id>.ics` with `If-None-Match: *` (`transport.go`), adopting the object on `412`, and taking a fresh UID on Google's `409` for a UID kept in its Bin (issue 1573); Graph `POST .../events` with `transactionId` `opentodo-<conn>-<task-id>` "so a creation retried after a lost answer makes no second event" (`graph_transport.go`). Those events carry `X-OPENTODO-TASK` (or Graph's extended property) and are excluded from the shown events (`shown.go`).
- **Shown calendars** are the connection's target and its read calendars (`Connection.shownURLs`, `shown.go`); each is a managed calendar subscription whose events are cached as occurrences in `calendar_events` with their remote address in `calendar_event_remote`. A calendar matched to a project (`calsync-project-calendars`) but not shown has no cache and no subscription.
- **The cycle's pull ignores unlinked objects of the target** (`cycle.pull`, only hrefs in `byHref` are fetched), so an event OpenTodo creates for the person is never mistaken for a task.
- **The device's event outbox** (`web/src/lib/calendarEventEdits.ts`, Dexie `eventOutbox: 'key, notBefore'` since v33) holds one `EventCommand` per event (`types.ts`): `key`, `connectionId`, `eventId`, `rev`, `base`, `patch` (`CalendarEventPatch | {delete: true}`), `next`, `notBefore`, `sending`. `refreshEvents` (`calendarFeeds.ts`) replaces the cache and re-applies queued commands.
- **The add menu.** An empty place of Day, Week or Month opens a menu on right-click or a long press (`web/src/app/calendar/addHere.tsx`, `AddHereItems`): Add task here…, and on the grid New frame here… and New slot here…. A double-click opens the add-task dialog. Dragging on an empty place does nothing.

## Goals / Non-Goals

**Goals:** create a single event in a writable connected calendar from the calendar view; same safety rules as edits; a retried create never makes a second event; works offline through the existing outbox; Undo.

**Non-Goals:** drag-to-create on the grid (a later step; this change keeps the gesture free for it), recurring events, guests and invitations, descriptions, locations, reminders and colours of new events, an assistant tool or `ot` command that creates events, creating in an ICS feed or a calendar that is not shown.

**This change lifts `calendar-event-edits`' "Non-Goals: create events"** for single events made by the person in the calendar view; the other non-goals of that change stand.

## Decisions

### D1. Which calendars can take a new event

A calendar can take a new event when all of these hold: calendar sync is on; the calendar is shown (the connection's target or one of its read calendars, so it has a managed subscription and a cache); the connection's `edit_events` is on; the calendar's `caps.create` is true. The device knows each from the managed subscription the events route already serves (`connectionId`, `calendarUrl`, `caps`, `editEvents`) and its `enabled` flag. The server checks the same, in this order, and refuses with the codes of D3.

Rejected: a separate "Create events in OpenTodo" switch. Creating is the same trust as editing and deleting, which the person already turned on per connection.

### D2. The device makes the UID; retries are the same create

The device makes the event's UID, a random UUID (v4, lower-case), before anything is queued. The server refuses any other shape (`400 invalid_input`, field `uid`), so no caller can pick an address or a UID of a task event.

- **CalDAV and Google:** `PUT <calendar URL><uid>.ics` with `If-None-Match: *` and no redirect (`DAV.DoOnce`, as event writes do). A `412` means the object exists: the server reads it, and when its UID is the one sent and it carries no `X-OPENTODO-TASK`, it is the same create, answered as written (`200` instead of `201`, D3); otherwise `409 event_changed`. A `409` from Google (the UID is held by a deleted event in its Bin) is `404 event_gone`: the event was made and deleted elsewhere, so nothing is written again.
- **Microsoft:** `POST /calendars/{id}/events` with `transactionId` `opentodo-<conn>-ev-<uid>`, the mechanism the task path already relies on. The answer's id is the event's address. Graph keeps its own `iCalUId`; the cache keys the event by what Graph reads back, so the device's UID is used only for idempotency and for the swap (D5 keeps the device's UID in the command).

### D3. REST contract

```
POST /api/v1/calendar-sync/connections/{id}/events
  body: {
    "calendarUrl": "https://caldav.example.com/cal/work/",   // a shown calendar of the connection
    "uid": "6f1c2e3a-...-...",                               // the device's UUID (D2)
    "summary": "Dentist",                                    // CleanSummary: 1 to 500 characters
    "start": {"date": "2026-12-11", "time": "14:00", "tz": "Europe/London"},
    "end":   {"date": "2026-12-11", "time": "15:00", "tz": "Europe/London"},
    "allDay": false                                          // all-day: dates only, end exclusive
  }
  201: {"event": <the event as the events route serves it: id, uid, rev, access>}
  200: the same, when D2's retry found the event already written
```

- Registered beside the edit routes with `signedIn.DemoDenied()` behind `gate`, without `.Reach()`; the same `calsync.event` limiter (600 writes an hour, shared with edits), the same 4 KB body limit and unknown-member refusal.
- **Times** go through `calsync.WhenOf`. A timed create SHALL carry `tz` on both points (`400 invalid_input` otherwise): a new event is never floating, so every device and the other calendar apps show it at the same instant (D6).
- **Errors** are the edit routes' table (`calendar-event-edits` D4) with these rows: `404 not_found` (connection not the caller's, or `calendarUrl` not one of its shown calendars), `403 event_edits_off`, `403 calendar_read_only` (`caps.create` false, or the remote answered 403), `400 invalid_input` (`uid`, `summary`, `start`, `end`, `allDay`, `calendarUrl`), `409 event_changed` (the address holds another object), `404 event_gone` (D2), `429 rate_limited`, `502 calendar_unreachable` (with `redirect_refused` for a 3xx, `unauthorized_remote`, `timeout`, and `remote_status` for any other failure such as 405, 415 or 507).
- **Audit:** `calendar_event.changed` with `event_action` `created`, the connection id and provider, never the title.
- Not an operation: nothing enters the op log, the export or a backup.

### D4. `Worker.CreateEvent` and `EventWriter.Create`

`internal/calsync/event_create.go`: `Worker.CreateEvent(ctx, CreateRequest{UserID, ConnID, Calendar, Event NewEvent}) (*EventResult, error)`, where `NewEvent{UID, Summary string; When EventWhen}`. Under `w.gate.Enter(ctx, InFlight, connID)` it: finds the connection (`not_found`); checks the calendar is in `shownURLs()` and resolves its managed subscription (`not_found`); checks `EditEvents` (`event_edits_off`) and `CapsOf().Create` (`calendar_read_only`); calls `writer.Create(ctx, calendar, ev, now)`; reads the single occurrence back (`occurrenceOf`); inserts it with `ReplaceManagedEvent(sub, occ.UID, occ.Instance, occ, remote)` (a delete of nothing, then the insert); `notify`; returns the decorated row. `Replaces` is empty.

`EventWriter` gains `Create(ctx, calendar string, ev NewEvent, now time.Time) (EventState, error)`:

- `davEvents.Create` builds a `VCALENDAR` with one `VEVENT`: `UID`, `DTSTAMP`, `CREATED`, `LAST-MODIFIED`, `SEQUENCE:0`, `SUMMARY` (escaped with `caldav.EscapeText` after `CleanSummary`), `DTSTART`/`DTEND` with `TZID` and a `VTIMEZONE` (`addTimezone`) or `VALUE=DATE` for all-day, `TRANSP:OPAQUE`, and no `ORGANIZER`, `ATTENDEE`, `RRULE` or `X-OPENTODO-*`. It reuses `pointProp` and `addTimezone` from `event_dav.go`. After the `PUT` it re-reads the ETag when the answer has none, as `Update` does.
- `graphEvents.Create` posts `subject`, `start`, `end` (`graphPoint`, the zone's Windows id or UTC), `isAllDay`, `showAs: busy`, `transactionId`; never `attendees`.
- Errors map through the existing `writeFailed`-style switch, except that a 403 never locks anything (there is no cached event yet) and does not change the calendar's caps (D7).

### D5. Device: the create command

`EventCommand` gains an optional `create?: NewCalendarEvent` (`{calendarUrl, uid, summary, start, end, allDay}`); for a create, `key` is `${connectionId}:new:${uid}`, `eventId` is the pending row's id `pending:${uid}`, `rev` is `''` and `patch` is `{}`. No Dexie version bump: the table's indexes do not change.

- **`createEvent(sub, input)`** in `calendarEventEdits.ts`, in one transaction: puts a pending `CalendarEvent` (`id: pending:<uid>`, the subscription, `summary`, times, `access: {update: false, delete: false, reason: 'saving'}`) and the command; then flushes.
- **Edits before it is sent** (the dialog reopened, a drag) merge into `create`; a **delete before it is sent** removes the command and the row. Once `sending`, a change waits in `next` and goes out as a `PATCH` against the id the server answers with, the existing mechanism for a moved event.
- **Flush:** `POST`; on `201` or `200` it deletes the pending row and puts the answered row in one transaction (the swap is by the command, not by id). A refusal (`4xx` other than `429`) removes the pending row and the command and shows the reason. A failure while online keeps the command in the failed state with Retry and Discard, as edits do (review decision of `calendar-event-edits`); offline it waits.
- **`refreshEvents`** keeps pending creates: after the fetched rows are put, it re-adds the pending row of each queued create unless a fetched row of the same subscription has its `uid` (the create landed but the answer was lost), in which case it drops the command and the pending row.

### D6. Time zones and all-day

The dialog shows times in the calendar view's zone and sends that zone's IANA name as `tz` on both points; an all-day event sends dates only, the end exclusive (a one-day event on 11 December is `2026-12-11` to `2026-12-12`). The pending row is drawn from the same values, so the block does not move when the server's row replaces it. Graph writes a zone without a Windows id as the same instant in UTC (the known limitation of `calendar-event-edits`).

### D7. A calendar that refuses the write

A `403` to the create answers `calendar_read_only`, writes nothing and leaves the calendar's `caps` as discovery found them: one refused create does not hide the calendar from the dialog, and rediscovery corrects a wrong claim. The device removes the pending row and says "This calendar didn't accept the event". Any other refusal (`405`, `415`, `507`, a 3xx) is `calendar_unreachable` with its reason.

### D8. Menu and dialog

- `AddHereItems` gains "New event here…" (`data-add-here="event"`, icon `calendar-plus` or the nearest in the icon set) after "Add task here…", shown when the device knows at least one calendar of D1. It appears on the grid (timed place) and in Month and the all-day lane (date only). A double-click keeps opening the add-task dialog.
- `NewEventDialog.tsx`, lazy-loaded (`React.lazy`) on the item: title (focused), calendar (a select of D1's calendars with each calendar's colour; the default is the last calendar used on this device, kept in `localStorage` behind try/catch, else the first), date, start and end (from the quarter hour, 60 minutes), an all-day switch (on when opened from a date-only place), Create and Cancel. Enter creates. End before start is refused in the form.
- After Create, a toast "Event created" with Undo: cancel before it is sent, `editEvent(row, {delete: true})` after (the delete's own 8-second wait is skipped for this Undo).
- Keyboard: the menu is already reachable; the dialog is a standard dialog (focus trap, Escape cancels). No new shortcut.

### D9. Encrypted accounts

Events are calendar data held by the account's provider, already cached server-side in plain text for the calendar view; a created event adds nothing new. No task data is involved.

### D10. Size

`createEvent` lives in `calendarEventEdits.ts`, which already loads with the calendar view. `NewEventDialog` is its own lazy chunk. The menu item adds a few hundred bytes to the calendar chunk; the first load is unchanged (bundle budget is ~710/712 KB gzip).

### D11. Test plan

- **Go (`internal/calsync`):** create on a writable CalDAV calendar writes one `PUT` with `If-None-Match: *` at `<uid>.ics`, caches the row and notifies once; all-day and zoned objects round-trip; a summary holding CR/LF cannot add properties; `412` with the same UID is adopted (one object on the fake server, `200`); `412` with another UID is `event_changed`; Google `409` is `event_gone`; `403` is `calendar_read_only` and caps are unchanged; a 3xx is one request and `redirect_refused`; edits off, `caps.create` false and a calendar not shown write nothing; Graph create sends `transactionId` and no attendees, and a repeated `POST` with it makes one event on `graphtest`.
- **Go (`internal/httpapi`):** each error row of D3, a non-UUID `uid`, a timed point without `tz`, a read or agent token, a workspace-limited token, the demo, the limiter, the audit event.
- **Web (`calendarEventEdits.test.ts`, fake-indexeddb):** an offline create shows the pending row and sends on reconnect; the swap replaces the pending row; a refusal removes it; an edit before send merges; a delete before send cancels without a request; a refresh keeps a pending create and drops it when the fetched rows hold its UID; Undo before and after send.
- **Web (component):** the menu item is hidden without a creatable calendar and shown with one; the dialog defaults (time, 60 minutes, all-day from Month), the calendar select lists only D1's calendars, Create calls `createEvent` once.

## Risks

- **Duplicate events on retry.** A lost answer followed by a retry could make a second event. Covered by D2 (device UID, `If-None-Match: *` and adoption on CalDAV; `transactionId` on Graph) and by `refreshEvents` dropping a pending create whose UID arrived (D5). Graph's `transactionId` window is the provider's; the task path already depends on it, and a test on `graphtest` names the expectation.
- **A calendar that refuses `PUT`.** Some servers claim `bind` but refuse a new object (403), or answer 405, 415 or 507 (quota). The create is refused visibly, the pending row goes, nothing is cached and the caps stay (D7); the person can pick another calendar.
- **Time zones and all-day.** A floating create would show at different instants on devices in other zones, so timed creates must carry `tz` (D3, D6). All-day ends are exclusive; an off-by-one would show a two-day event, so the tests check the written `DTEND;VALUE=DATE` and Graph's `end.dateTime`. Outlook shows events in a zone without a Windows id as UTC events (known limitation).
- **Cache versus server row swap.** The pending row (`pending:<uid>`) and the server's row (a hashed id) coexist for an instant during a refresh; D5 swaps in one transaction and `refreshEvents` matches by subscription and UID, so the block never doubles. Microsoft keeps its own `iCalUId`, so the refresh cannot match by UID there: the swap is by the command's answer, a refresh never re-adds a create that is `sending`, and after a lost answer on Microsoft the pending row can show beside the real event until Retry (which `transactionId` answers with the same event, then swaps) or Discard. Stamping the device UID into a Graph extended property would close this; it is left out to keep Graph writes as small as the task path's.
- **Event in the target calendar.** An event created in the connection's target calendar lives beside task events. It carries no OpenTodo mark and no link, so the cycle never turns it into a task or deletes it (`cycle.pull` reads only linked objects), and it is shown with the other events.
