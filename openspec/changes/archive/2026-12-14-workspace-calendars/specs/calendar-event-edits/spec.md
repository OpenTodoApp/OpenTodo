# Spec Delta

## MODIFIED Requirements

### Requirement: Events can be changed and deleted in the connected calendar
While calendar sync is on, a signed-in user SHALL move, resize, rename and delete an event of a calendar of one of their connections through `PATCH` and `DELETE /api/v1/calendar-sync/connections/{id}/events/{eventId}`, when the connection's "Edit events in OpenTodo" is on, the calendar's capability allows the change and the event is not locked. The `PATCH` body SHALL be JSON of at most 4 KB (413 `too_large` above) with no unknown members, with dates as `YYYY-MM-DD`, times as 24-hour `HH:MM` and zones as IANA names (a timed `start` and `end` without `tz` keep the zone of a zoned event), and SHALL carry the `rev` the caller saw and any of `summary`, `start` and `end` together, and `allDay`; it SHALL answer 200 with the event as the calendar now holds it (with its new `id`, `rev` and `access`) and `replaces`, the id it had. The `DELETE` SHALL carry `rev` and answer 204. The server SHALL write to the remote calendar with a precondition on the event's version, keep every property of the remote event it does not change, never send an invitation or update to guests, refresh its cached copy, record an audit event without the title and wake the user's other devices. The route SHALL answer 404 `calendar_sync_disabled` while the owner's switch is off, 403 `demo_restricted` on the public demo, 401 `unauthorized` without credentials, 403 `insufficient_scope` to read and agent tokens, 403 `token_restricted` to tokens limited to chosen workspaces, 404 `not_found` for a connection or event that is not the caller's, 403 `event_edits_off`, 403 `calendar_read_only`, 422 `event_not_editable`, 400 `invalid_input`, 404 `event_gone`, 429 `rate_limited` over 600 changes an hour, and 502 `calendar_unreachable` when the calendar fails. Every write to the calendar (`PUT`, `PATCH`, `DELETE`) SHALL be sent once and SHALL NOT follow an HTTP redirect: a 3xx answer SHALL be a 502 `calendar_unreachable` error with the reason `redirect_refused`, with nothing cached. Before any other check the server SHALL remove every control character, U+2028 and U+2029 from `summary` and trim it; the result SHALL be 1 to 500 characters, and a summary SHALL NOT be able to add properties or components to the calendar object. An event edit SHALL NOT be an operation: it SHALL NOT appear in the op log, the export or a backup.

#### Scenario: Move an event
- **WHEN** a user PATCHes an event of 09:00 to 09:30 on 2026-11-12 with `start` 10:00 and `end` 10:30 the same day and its current `rev`
- **THEN** the calendar holds the event at 10:00 to 10:30, its alarms and other properties unchanged, the response carries the event with a new `id`, a new `rev` and `replaces` set to the old id, and the user's other devices show the new time without reloading

#### Scenario: Rename an event
- **WHEN** a user PATCHes `{"rev": "...", "summary": "Planning"}` on a CalDAV event
- **THEN** the calendar object is written back whole with `If-Match` and only the summary and the bookkeeping properties changed

#### Scenario: Delete an event
- **WHEN** a user sends `DELETE` with the event's `rev`
- **THEN** the calendar no longer holds the event, the response is 204, the cached copy is gone and other devices stop showing it

#### Scenario: Not an operation
- **WHEN** an event is moved
- **THEN** no operation is written, the export and a backup contain no trace of the edit, and a device that was offline learns the new time from the events route, not from sync

#### Scenario: Edits off
- **WHEN** a user PATCHes an event of a connection whose `edit_events` is off
- **THEN** the response is a 403 `event_edits_off` error and the calendar is not contacted

#### Scenario: Read-only calendar
- **WHEN** a user PATCHes an event of a calendar whose caps are false
- **THEN** the response is a 403 `calendar_read_only` error and nothing is written

#### Scenario: Invalid change
- **WHEN** a user sends `start` without `end`, an end before the start, an unknown time zone or an empty summary
- **THEN** the response is a 400 `invalid_input` error naming the field and nothing is written

#### Scenario: Another user's event
- **WHEN** a user PATCHes an event id of a different account, or an id that is not cached
- **THEN** the response is a 404 `not_found` error

#### Scenario: Unauthenticated
- **WHEN** either route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Agent or read token
- **WHEN** a read token or an agent token calls either route
- **THEN** the response is a 403 `insufficient_scope` error

#### Scenario: Token limited to workspaces
- **WHEN** a full token limited to chosen workspaces calls a PATCH or a DELETE of an event
- **THEN** the response is a 403 `token_restricted` error and the calendar is not contacted

#### Scenario: A limited token reads no connected calendar
- **WHEN** that token calls the events route
- **THEN** the response holds no event and no entry of a connected calendar

#### Scenario: Redirected write
- **WHEN** the calendar server answers a PUT, PATCH or DELETE of an event with a 301, 302, 307 or 308
- **THEN** the redirect is not followed, exactly one write request was sent, the response is a 502 `calendar_unreachable` error naming `redirect_refused`, and the cached event is unchanged

#### Scenario: A title cannot add properties
- **WHEN** a user PATCHes a CalDAV event with a summary holding a line break followed by `ATTENDEE:mailto:x@example.com`, or `END:VEVENT` and `BEGIN:VEVENT` on their own lines
- **THEN** the control characters are removed, the calendar object written has the same properties and components as before with only the summary and the bookkeeping properties changed, and no attendee or event is added

#### Scenario: Over-long title
- **WHEN** a user PATCHes a summary of 501 characters, or one made only of control characters
- **THEN** the response is a 400 `invalid_input` error naming `summary` and nothing is written

#### Scenario: Calendar unreachable
- **WHEN** the calendar server times out during a write
- **THEN** the response is a 502 `calendar_unreachable` error naming the reason, nothing is changed in the cache and the connection's other settings are untouched

#### Scenario: Microsoft event
- **WHEN** a user moves a single Outlook event they organise and that has no attendees
- **THEN** the server sends Graph a `PATCH` with `If-Match` set to the event's `@odata.etag` and only `start` and `end`, and the response holds the event with Graph's new ETag's `rev`
