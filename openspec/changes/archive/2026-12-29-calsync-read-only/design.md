# Design

## D1. Where read-only lives

A side table `calsync_read_only(connection_id)`, a row meaning read-only, like `calsync_scopes` and `calsync_event_edit`: `calsync_connections` keeps its exact columns, and an older binary sees `target_url = ''` and takes the connection for one waiting in `choose_calendar`, so it syncs nothing and writes nothing. Server configuration of the connection: never an op, never synced, not in the export; it changes only online, like every connection setting, and needs no convergence.

## D2. Becoming read-only

`read_only: true` clears the target exactly as a new target does (links, sync token, CTag and cursors are forgotten, a `calendar_missing`, `calendar_read_only` or `write_refused` stop is cleared), and also removes the calendar-per-project matches and their states and the event edit row. Events written before stay in the calendar as ordinary events, as with a new target or a deleted connection. A `target` removes the row. `read_only` with a `target`, a non-empty `project_calendars`, or `edit_events`/`assistant_edits` set to true while the connection stays read-only is `400 invalid_input`; the audit event names `read_only` among the changed settings. Turning it on waits for the connection's cycle or event edit in progress (the worker's per-connection gate), so nothing started with the old client writes after the answer.

## D3. The cycle

`Cycle` of a read-only connection builds the transport and runs only `readCalendars` (shown calendars, stored as managed subscriptions as today), then `Success` with no sync token. No task is loaded, no event read back, nothing pushed. `Due` and `NextDue` treat a read-only connection as syncable without a target; `State` never answers `choose_calendar` for it.

## D4. A guard below the cycle

`DAV.send` and `Graph.do` refuse, before building the request, any method other than GET, HEAD, OPTIONS, PROPFIND and REPORT when the client belongs to a read-only connection (`Worker.Client`, `graphFor`), with reason `read_only`. Every path that writes (task push, event edits) goes through these two functions, so a future bug cannot reach the account. `EditEvents` and `AssistantEdits` read as off for a read-only connection whatever the table says.

## D5. Credentials

Unchanged: the app password or token stays in `<data>/secrets/calendar-sync.json`, never in an answer or a log line; the new log line names only the connection id.

## D6. Screen

No new pattern: **None** is the first entry of the existing "Write tasks into" picker, and the default when no calendar of the account can be written. With None the dialog hides **Write to**, **Tasks from**, **Include tasks without a time** and the event edit switches, and its line says a read-only app password is enough; the card replaces "Tasks go to …" with "Only shows calendars · N calendars shown". The dialog only gets shorter, so the interface budget of `docs/interface-guide.md` is unchanged (no chrome above a list, no task property, no sidebar destination, no scroll region, no shortcut).
