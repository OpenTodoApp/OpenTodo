## ADDED Requirements

### Requirement: Events can be created in a connected calendar
While calendar sync is on, a signed-in user SHALL create a single event in a calendar of one of their connections through `POST /api/v1/calendar-sync/connections/{id}/events`, when the calendar is shown in the calendar view (the connection's target or one of its read calendars), the connection's "Edit events in OpenTodo" is on and the calendar's `caps.create` is true. This lifts the "create events" non-goal of the change that introduced event edits; creating recurring events, events with guests and drag-to-create stay out of scope. The body SHALL be JSON of at most 4 KB with no unknown members, carrying `calendarUrl`, `uid` (a lower-case UUID made by the device), `summary`, `start`, `end` and `allDay`; a timed `start` and `end` SHALL both carry an IANA `tz`, and an all-day pair SHALL hold dates only with an exclusive end. The server SHALL clean `summary` with the same rule as edits (control characters, U+2028 and U+2029 removed, trimmed, 1 to 500 characters), write an event with no organiser, guests, recurrence or OpenTodo task mark, send no invitation, cache it, record the audit event `calendar_event.changed` with the action `created` and without the title, wake the user's other devices and answer 201 with the event as the events route serves it. The route SHALL answer with the codes of the edit routes: 404 `calendar_sync_disabled`, 403 `demo_restricted`, 401 `unauthorized`, 403 `insufficient_scope` to read and agent tokens, 403 `token_restricted` to tokens limited to chosen workspaces, 404 `not_found` for a connection that is not the caller's or a calendar that is not one of its shown calendars, 403 `event_edits_off`, 403 `calendar_read_only` when `caps.create` is false or the calendar answers 403, 400 `invalid_input` naming the field, 429 `rate_limited` over 600 event writes an hour (shared with edits) and 502 `calendar_unreachable` when the calendar fails or answers a write with a redirect. A create SHALL NOT be an operation.

#### Scenario: Create a timed event
- **WHEN** a user with edits on POSTs `{"calendarUrl": "<work calendar>", "uid": "<uuid>", "summary": "Dentist", "start": {"date": "2026-12-11", "time": "14:00", "tz": "Europe/London"}, "end": {"date": "2026-12-11", "time": "15:00", "tz": "Europe/London"}, "allDay": false}`
- **THEN** the work calendar holds one event "Dentist" from 14:00 to 15:00 London time with that UID and no attendees, the response is 201 with the event's `id`, `rev` and `access`, and the user's other devices show it without reloading

#### Scenario: Create an all-day event
- **WHEN** a user POSTs an all-day event with `start` `2026-12-11` and `end` `2026-12-12`
- **THEN** the calendar holds a one-day event on 11 December, written with dates only

#### Scenario: Floating time refused
- **WHEN** a user POSTs a timed `start` and `end` without `tz`
- **THEN** the response is a 400 `invalid_input` error naming `start` and the calendar is not contacted

#### Scenario: Calendar cannot take new events
- **WHEN** a user POSTs to a calendar whose `caps.create` is false, or to a connection whose `edit_events` is off
- **THEN** the response is a 403 `calendar_read_only` or `event_edits_off` error and the calendar is not contacted

#### Scenario: Calendar not shown
- **WHEN** a user POSTs with a `calendarUrl` that is not the connection's target or one of its read calendars
- **THEN** the response is a 404 `not_found` error and nothing is written

#### Scenario: Calendar refuses the write
- **WHEN** the calendar answers the write with 403
- **THEN** the response is a 403 `calendar_read_only` error, nothing is cached and the calendar's capabilities are unchanged

#### Scenario: Invalid UID
- **WHEN** a user POSTs a `uid` that is not a UUID
- **THEN** the response is a 400 `invalid_input` error naming `uid` and nothing is written

#### Scenario: Not an operation
- **WHEN** an event is created
- **THEN** no operation is written and the export and a backup contain no trace of it

#### Scenario: Not a task
- **WHEN** an event is created in the connection's target calendar and the next sync cycle runs
- **THEN** the event stays an event: no task is created, changed or removed, and the event is not deleted

### Requirement: A retried create makes one event
The server SHALL treat a create sent again with the same `uid` as the same create. For CalDAV and Google it SHALL write with `If-None-Match: *` at an address named after the UID; when the calendar answers 412 and the object there has the same UID and no OpenTodo task mark, it SHALL answer 200 with that event and write nothing; when the object has another UID it SHALL answer 409 `event_changed`; when Google answers 409 because the UID belongs to a deleted event it SHALL answer 404 `event_gone`. For Microsoft it SHALL send a `transactionId` derived from the connection and the UID.

#### Scenario: Answer lost, create sent again
- **WHEN** a CalDAV create reaches the calendar, the answer is lost, and the device sends the same body again
- **THEN** the calendar still holds one event, and the response is 200 with that event

#### Scenario: Microsoft retry
- **WHEN** a Microsoft create is sent twice with the same `uid`
- **THEN** the calendar holds one event

#### Scenario: Created then deleted elsewhere
- **WHEN** a Google create is retried after the event was deleted in Google Calendar and Google refuses the UID
- **THEN** the response is a 404 `event_gone` error and no event is written

### Requirement: Creates are queued on the device and shown at once
A device SHALL show a new event at once as a pending event and queue its create in the device's event outbox; it SHALL send it when online and replace the pending event with the server's event in one step. A change made to a pending event before it is sent SHALL be merged into the create, and a delete before it is sent SHALL cancel the create without a request. A refusal SHALL remove the pending event and say why; a failure while online SHALL keep the create with Retry and Discard, as edits do. A refresh of the events SHALL keep a pending create, and SHALL drop it when the refreshed events already hold an event of that calendar with its UID. Signing out SHALL clear queued creates with the rest of the outbox.

#### Scenario: Create offline
- **WHEN** a user creates an event while offline
- **THEN** the event shows at once as saving, and when the device is back online it is created and shows as a normal event, without a second copy

#### Scenario: Refused create
- **WHEN** the server refuses a create with `calendar_read_only`
- **THEN** the pending event goes and a message says the calendar didn't accept the event

#### Scenario: Delete before it is sent
- **WHEN** a user creates an event offline and deletes it before the device is online
- **THEN** no request is sent and the event is gone

#### Scenario: Refresh after a lost answer
- **WHEN** a create reached the calendar but the device missed the answer, and the events are refreshed
- **THEN** the device shows the calendar's event once and drops its queued create

### Requirement: New events are made from the calendar view
The menu of an empty place in Day, Week and Month SHALL offer "New event here…" when at least one calendar can take a new event, and SHALL NOT offer it otherwise. It SHALL open a dialog with a title, a calendar chosen among the calendars that can take a new event (the last one used on the device by default), a date, start and end times (from the place's quarter hour, 60 minutes long) and an all-day switch (on when opened from a place without a time). Create SHALL create the event and show a message with Undo: Undo before the create is sent SHALL cancel it, and after SHALL delete the event. The dialog SHALL be reachable and usable with the keyboard, and SHALL load only when it is opened. A double-click on an empty place SHALL keep opening the add-task dialog, and dragging on an empty place SHALL keep doing nothing in this change.

#### Scenario: New event from the grid
- **WHEN** a user right-clicks an empty place of Week at 14:00 on Thursday and chooses "New event here…"
- **THEN** a dialog opens with Thursday, 14:00 to 15:00, the last calendar used and the title focused, and Create puts the event on the grid

#### Scenario: New event from Month
- **WHEN** a user opens the menu on a day of Month and chooses "New event here…"
- **THEN** the dialog opens for that day with all-day on

#### Scenario: No writable calendar
- **WHEN** no connection has "Edit events in OpenTodo" on, or none of its shown calendars can take a new event
- **THEN** the menu offers Add task here… and the grid items, without "New event here…"

#### Scenario: Undo a create
- **WHEN** a user creates an event and presses Undo in the message
- **THEN** the event is gone from the grid and from the calendar
