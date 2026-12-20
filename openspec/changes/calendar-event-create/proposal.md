# Create calendar events in the calendar

## Why

Connected calendars can already be edited from OpenTodo (`calendar-event-edits`): an event can be moved, resized, renamed and deleted in Day and Week. An event cannot be made there, though. Today the only way to put something new into a connected calendar from OpenTodo is to add a task with a time to a project whose events go to that calendar (`calsync-project-calendars`), and the result is a task, not a plain event. People who plan their day in the calendar view then switch to another app to block an hour for a meeting (#2057).

The pieces are there: each calendar of a connection already reports `caps.create` from the account's permissions (served by `calendar-event-edits`, "used by nothing here"); the event write path (`Worker.EditEvent`, the `EventWriter`, the cache swap and the device outbox) exists; and the sync cycle already creates events safely for tasks (a CalDAV `PUT` with `If-None-Match: *`, a Graph `POST` with a `transactionId`).

## What Changes

- **This change lifts calendar-event-edits' "Non-Goals: create events"** (`openspec/changes/archive/2026-11-24-calendar-event-edits/design.md`, Goals / Non-Goals; proposal "Out of scope": "Creating events, drag-to-create"). Creating single, guest-free events is now in scope; drag-to-create stays out (a later step).
- **"New event here…" in the add menu.** The menu of an empty place (right-click, or a long press on touch) in Day, Week and Month gains "New event here…" beside "Add task here…", when at least one calendar can take a new event. It opens a small dialog, loaded lazily: title, calendar, start and end (60 minutes from the quarter hour by default; all-day from the all-day lane and Month), and an all-day switch.
- **Which calendars.** A calendar can take a new event when it is shown in the calendar view (the connection's target or a read calendar), its connection's "Edit events in OpenTodo" is on and its `caps.create` is true. Nothing new to turn on.
- **A new route**, `POST /api/v1/calendar-sync/connections/{id}/events`, executed by a new `Worker.CreateEvent` under the connection's lock and written by a new `EventWriter.Create` (CalDAV and Google: `PUT` with `If-None-Match: *` at an address named after the event's UID; Microsoft: `POST` with a `transactionId`). Same checks, limits, audit and error envelope as the edit routes.
- **The device names the event.** The device makes the event's UID, so a retried create is the same create: a CalDAV `412` adopts the event already written, Graph's `transactionId` drops a second `POST`.
- **Offline.** A create made offline waits in the device's event outbox as a pending event, visible at once; edits and a delete before it is sent change or cancel the queued create. A refusal removes the pending event and says why.
- **Undo.** The toast's Undo cancels a create not yet sent, and deletes the event once it was.
- **Not in this change:** drag-to-create on the grid, recurring events, guests, descriptions, locations, reminders and colours of new events, an MCP or in-app assistant tool that creates events, and creating from `ot`.

## Scope against #2057

#2057 asks for two things: creating an event from the grid, and an event editor (title, time, all-day, calendar, location, description, busy/free). This change covers the first part only, through a menu item and a small dialog rather than the Task / Event choice on drag or double-click that the issue sketches: a double-click keeps opening the add-task dialog, and dragging on an empty place stays free for a later drag-to-create. **The event editor is out of scope.** Moving, resizing, renaming and deleting are already covered by `calendar-event-edits`; location, description and busy/free stay for a later change.

Related open issues, also out of scope: #2058 (editing recurring events: this, this and following, all), #2059 (guests, RSVP and a Join link) and #2311 (writing a slot to the connected calendar as busy, and drag to block time). Creating an event here reuses none of their mechanisms and blocks none of them; #2311's drag-to-block and a later drag-to-create should agree on one gesture.

Roadmap: advances step 2 of the plan in #1233 (the `calendar-event-edits` row of `ROADMAP.md` is step 1) and refs #2057.

Nothing is **BREAKING**: one new route, additive response fields, no migration, no Dexie version bump (the `eventOutbox` table takes a new command shape; its indexes do not change), no op field, no new scope or environment variable.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `calendar-event-edits`: new requirements for creating an event (route, which calendars, idempotent retries, the outbox, the menu and dialog). Existing requirements are unchanged.

## Impact

- **Server:** `internal/calsync/events.go` (`EventWriter.Create`, `NewEvent`), `event_dav.go` and `event_graph.go` (`Create`), `event_create.go` (new: `Worker.CreateEvent`), `internal/calfeed` (a VEVENT builder for a plain event), `internal/httpapi/calsync_events.go` (the `POST` route), `internal/audit` (the `created` event action).
- **Web:** `web/src/lib/types.ts` (`EventCommand` create shape, `NewCalendarEvent`), `api.ts` (`createCalendarEvent`), `calendarEventEdits.ts` (`createEvent`, the flush of a create), `calendarFeeds.ts` (pending creates survive a refresh), `web/src/app/calendar/addHere.tsx` (the menu item), `web/src/app/calendar/NewEventDialog.tsx` (new, lazy).
- **Docs and checks:** `docs/calendar-sync.md`, `docs/calendar-views.md`, `docs/api.md`, `scripts/ux-audit/screens.json`, the message catalogs, `changelog.d/Added/calendar-event-create.md`.
- **Size:** the dialog and the create code load with the calendar view or later, never on the first load.
