# calendar-sync Specification

## Purpose
Lets a user connect a calendar account they already use (any CalDAV server with an app password, or Google Calendar through OAuth) so their dated tasks appear there as events, and moving, resizing, renaming or deleting those events changes the tasks, under one owner switch and the outbound policy shared with webhooks, calendar subscriptions and issue connections.

## Requirements

### Requirement: Off by default, enabled by the owner
Calendar sync SHALL be disabled until the owner enables it in Settings or through `PUT /api/v1/settings/calendar-sync`. While disabled, every `/api/v1/calendar-sync` route SHALL answer 404 `calendar_sync_disabled` and the server SHALL contact no calendar. The switch SHALL take effect without a restart, SHALL be stored as the server setting `calendar_sync.enabled` and SHALL be audited as `settings.changed`. Every signed-in user SHALL read it through `GET /api/v1/settings/calendar-sync`, which also says whether Google and whether Microsoft can be connected; only the owner SHALL change it.

#### Scenario: Default
- **WHEN** a server starts and the owner has never touched the setting
- **THEN** `GET /api/v1/settings/calendar-sync` reports `enabled: false`, `GET /api/v1/calendar-sync/connections` answers 404 and no outbound request is made

#### Scenario: Owner enables it
- **WHEN** the owner sends `PUT /api/v1/settings/calendar-sync` with `{"enabled": true}`
- **THEN** the routes work on the next request, enabled connections are synced within a minute, and the audit log holds a `settings.changed` event for `calendar_sync.enabled`

#### Scenario: Member cannot change it
- **WHEN** a member calls `PUT /api/v1/settings/calendar-sync`
- **THEN** the response is a 403 `forbidden` error and the setting is unchanged

#### Scenario: Unauthenticated
- **WHEN** `/api/v1/settings/calendar-sync` is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Which providers can be connected
- **WHEN** a Google client is complete and no Microsoft client is set
- **THEN** `GET /api/v1/settings/calendar-sync` reports `google: true` and `microsoft: false`, and no Microsoft host is contacted

### Requirement: Google client configured by the owner
The owner SHALL be able to store a Google OAuth client id and secret through `PUT /api/v1/settings/calendar-sync/google`, or set them with the optional `OPENTODO_GOOGLE_CLIENT_ID` and `OPENTODO_GOOGLE_CLIENT_SECRET` (or `OPENTODO_GOOGLE_CLIENT_SECRET_FILE`), which then take precedence and make the fields read-only. The secret SHALL be stored in `<data>/secrets/calendar-sync.json` and SHALL never be returned; `GET /api/v1/settings/calendar-sync/google` SHALL report the client id, whether a secret is set, whether the values come from the environment and the redirect URI to register. Changing the client SHALL need the owner's session or an admin token and SHALL be audited as `settings.changed` without the values. Without a complete client, Google SHALL NOT be offered.

#### Scenario: Owner stores a client
- **WHEN** the owner sends `PUT /api/v1/settings/calendar-sync/google` with a client id and a secret
- **THEN** the response reports `secret_set: true` without the secret, and members' `GET /api/v1/settings/calendar-sync` reports `google: true`

#### Scenario: Full token refused
- **WHEN** a full-access API token calls `PUT /api/v1/settings/calendar-sync/google`
- **THEN** the response is a 403 `insufficient_scope` error and nothing changes

#### Scenario: Environment wins
- **WHEN** `OPENTODO_GOOGLE_CLIENT_ID` and `OPENTODO_GOOGLE_CLIENT_SECRET` are set
- **THEN** the GET reports `from_env: true`, the PUT answers 409 `managed_by_environment`, and Google can be connected

### Requirement: Connection management
A signed-in user SHALL create, list, change, enable or disable and delete their own calendar connections through Settings and `GET`/`POST /api/v1/calendar-sync/connections` and `PATCH`/`DELETE /api/v1/calendar-sync/connections/{id}`. A user SHALL have at most 3 connections and SHALL never see or touch another account's. Connections are server data: never operations, never synced, never exported, so managing them needs a connection to the server; offline, the panel shows the last loaded connections with actions off. Deleting a connection SHALL remove its secret and stop all syncing; tasks SHALL stay as they are and events already written SHALL stay in the calendar.

#### Scenario: Create a CalDAV connection
- **WHEN** a user POSTs `{"server_url": "https://caldav.fastmail.com", "username": "me@example.com", "password": "<app password>"}` from a recently confirmed session
- **THEN** the server discovers the account's calendars, the response is 201 with the connection in the state `choose_calendar` and its calendars that hold events, and the password is never in the response

#### Scenario: Unauthenticated
- **WHEN** any `/api/v1/calendar-sync` route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Password refused
- **WHEN** the calendar server answers 401 to discovery
- **THEN** the response is a 400 `unauthorized_remote` error naming the password, and nothing is stored

#### Scenario: Fourth connection
- **WHEN** a user with 3 connections creates another
- **THEN** the response is a 409 `limit_reached` error and nothing is stored

#### Scenario: Another user's connection
- **WHEN** a user changes or deletes a connection id of a different account
- **THEN** the response is a 404 `not_found` error

#### Scenario: Stale session
- **WHEN** a session that has not proved its identity within the fresh window creates a connection or sends a new password
- **THEN** the response is a 403 `reauth_required` error and nothing changes

#### Scenario: Choose the calendars
- **WHEN** a user PATCHes `{"target": "<calendar url>", "read": ["<calendar url>"]}` with calendars of that connection
- **THEN** the connection is due for a sync at once, and a URL that is not one of its writable calendars is refused with 400 `invalid_input`

### Requirement: Connecting Google
With a Google client configured, a user SHALL connect Google Calendar through `POST /api/v1/calendar-sync/google/start`, which needs a recently confirmed session and returns Google's authorization address with a single-use state bound to the user and a PKCE challenge, valid for 10 minutes. Google SHALL return the browser to `GET /api/v1/calendar-sync/google/callback`, which SHALL accept only the signed-in session the state belongs to, exchange the code, store the refresh token as the connection's secret, discover the calendars and redirect to the Calendar sync panel. The same flow with a connection id SHALL reconnect that connection.

A client ID that does not have the shape Google issues (digits, a dash, a key and `.apps.googleusercontent.com`) SHALL be refused when the owner saves it, with 400 `google_client_id_invalid`, and a start with such a client ID (from the environment or saved before) SHALL be refused with 409 `google_client_id_invalid` without opening Google, whose own page for an unknown client never returns to OpenTodo. The panel SHALL show it as a translated message with a link to "Google refused the client" in the guide.

When the request to start carries an `Origin` that is not the origin of the redirect address (scheme, host and port), the start SHALL be refused with 409 `base_url_mismatch` and no state SHALL be stored. A failed sign-in SHALL name its cause in the address it returns to: `denied` for Google's `access_denied`, `redirect_uri_mismatch` for Google's refusal of the redirect address, `authorization_failed` for any other error from Google or a missing code (Google's own text SHALL never be copied into the address), `google_client_refused` when Google refuses the owner's client id or secret, `scope_not_granted` when the granted scopes leave out the calendar scope, and `caldav_api_disabled` when Google's CalDAV answers 403 to the fresh grant. The panel SHALL show each as a translated message with a link that opens the calendar sync guide at the section that fixes it. No message, address or log line SHALL carry the client secret, a code or a token.

#### Scenario: Connect
- **WHEN** a user starts the flow, consents at Google and Google redirects back with a code and the state
- **THEN** a Google connection exists in the state `choose_calendar`, the refresh token is only in the secrets file, and the browser lands on Settings → Integrations → Calendar sync

#### Scenario: Wrong state
- **WHEN** the callback arrives with an unknown, expired, used or another user's state
- **THEN** no connection is created and the browser lands on the panel with an error

#### Scenario: No client
- **WHEN** a user calls the start route while no Google client is configured
- **THEN** the response is a 409 `google_not_configured` error

#### Scenario: Redirect address is not the page's
- **WHEN** the server runs behind a proxy without `OPENTODO_BASE_URL`, so the redirect address starts with `http://`, and a user on the `https://` page chooses Connect Google
- **THEN** the start answers 409 `base_url_mismatch`, Google is not opened, and the panel says to set `OPENTODO_BASE_URL` with a link to "Wrong address behind a proxy" in the guide

#### Scenario: CalDAV API not enabled
- **WHEN** Google grants the sign-in but its CalDAV answers 403 to discovery
- **THEN** no connection is created, the browser lands on the panel with `calendar-sync=caldav_api_disabled`, and the panel says the CalDAV API is not enabled with a link to "The CalDAV API is not enabled"

#### Scenario: Calendar permission unticked
- **WHEN** the token Google returns lists scopes without `https://www.googleapis.com/auth/calendar`
- **THEN** no connection is created and the panel says the calendar permission was not allowed

#### Scenario: Google's error is not copied
- **WHEN** the callback arrives with a valid state and `error=<script>`
- **THEN** the browser lands on the panel with `calendar-sync=authorization_failed`

#### Scenario: A value that is not a Google client ID
- **WHEN** the owner saves `GOCSPX-…` (a secret), a quoted ID or any value not ending in `.apps.googleusercontent.com` as the client ID
- **THEN** the save answers 400 `google_client_id_invalid` and the stored client does not change, and Connect Google with such an ID from the environment answers 409 `google_client_id_invalid` with a link to "Google refused the client"

### Requirement: Tasks written to the calendar
For a connection with a target calendar, the server SHALL write each task of the user's task feed selection (open, visible to the user, with a due date from 30 days back to 365 days ahead) as one event `<task-id>.ics` with the task id as UID: a timed task as an event of its estimate (30 minutes without one) in its zone; a floating timed task at its wall-clock time in the calendar's time zone, with that zone's TZID and VTIMEZONE, when the calendar names one (as read by discovery, which runs on connecting, on **Sync now** and on a reconnect), and floating otherwise; a time in a daylight saving gap SHALL be written as given, as RFC 5545 defines how clients read it, and read back unchanged; so every calendar app shows the same time (a client may read a floating time as UTC); reading it back SHALL keep the task floating at the event's wall time in its zone; a date-only task as an all-day event only when **Include tasks without a time** is on. A recurring task SHALL be written as its next occurrence. The event SHALL carry the task's notes as its description (none for an encrypted account) and a link to the task's page, `<base URL>/task/<id>`, as its URL (a Microsoft event, which has no URL, ends its text with the link); a change of the notes, or of the time zone a floating task is written in, SHALL rewrite the event, while reading the calendar back SHALL compare only its times and title. Creation SHALL use `If-None-Match: *`; when the calendar refuses the task id as UID with 409 (Google keeps a deleted event's UID in its Bin for 30 days), the event SHALL be created once more with the UID `<task-id>-<8 hex digits>` as `<that UID>.ics`, and every later change of it SHALL keep that UID. Changes and deletions `If-Match` with the stored ETag. Completed, deleted, undated and out-of-window tasks SHALL have their event removed. Offline edits reach the calendar after the device syncs and the next cycle runs.

#### Scenario: A timed task
- **WHEN** a task is due 2026-11-03 at 09:00 in Europe/Berlin with an estimate of 45 minutes
- **THEN** within a cycle the target calendar holds an event from 09:00 to 09:45 Europe/Berlin titled like the task

#### Scenario: A floating task in a calendar with a time zone
- **WHEN** the target calendar's time zone is Europe/Amsterdam and a floating task is due 2026-11-26 at 13:00, another 2027-07-01 at 10:00
- **THEN** the events start at `DTSTART;TZID=Europe/Amsterdam:20261126T130000` (12:00 UTC) and `DTSTART;TZID=Europe/Amsterdam:20270701T100000` (08:00 UTC), the calendar object carries the Europe/Amsterdam VTIMEZONE, and the next cycle changes and writes nothing

#### Scenario: A floating task in a daylight saving gap
- **WHEN** the target calendar's time zone is Europe/Amsterdam and a floating task is due 2027-03-28 at 02:30, a time the clocks skip
- **THEN** the event starts at `DTSTART;TZID=Europe/Amsterdam:20270328T023000` and ends 30 minutes after the instant RFC 5545 gives it (04:00), and the next cycle leaves the task at 02:30 and writes nothing

#### Scenario: An event written floating before
- **WHEN** a floating task's event was written as a floating time and the calendar's time zone is then read, on connecting, on **Sync now** or on a reconnect (the only times discovery runs)
- **THEN** the next cycle writes the event once more in that zone and the cycle after writes nothing

#### Scenario: Notes added later
- **WHEN** a multi-day task's event exists and the user then adds notes to the task
- **THEN** the next cycle rewrites the event with the notes as its description and its URL pointing at the task, and the cycle after writes nothing

#### Scenario: A date-only task with the option off
- **WHEN** a task is due 2026-11-03 without a time and the option is off
- **THEN** no event is written for it

#### Scenario: Task completed
- **WHEN** the user completes a task whose event exists
- **THEN** the next cycle deletes the event

#### Scenario: A task written again after its event went to Google's Bin
- **WHEN** a task's event was removed because the task was completed, and the task is reopened
- **THEN** the next cycle creates its event as `<task-id>-<8 hex digits>.ics` with that UID instead of failing with `http_409`, and a later rename of the task rewrites that event

### Requirement: Calendar changes come back to the task
For the events it wrote, the server SHALL read changes from the target calendar every 5 minutes and about 20 seconds after the user's own task changes, using `sync-collection` with a sync token where the server supports it and an ETag listing otherwise. A new start, end or all-day state SHALL become the task's due (a timed event's length its estimate); a new title SHALL become the task's title; a deleted event SHALL leave the task without a due date and SHALL never delete or complete it. Every change SHALL be an op applied through the op log with device `calsync:<connection-id>`, so devices converge on it with their next sync like with any other device's edit. Events the server did not write SHALL never change and SHALL never become tasks. No answer the server reads SHALL exceed 4 MB: when the listing of changes would, the server SHALL read back only the events it wrote, by `calendar-multiget` in batches of at most 50, treat an event the calendar no longer has as deleted and a new ETag as a change, and continue from the calendar's current sync token; changed events SHALL be read back in batches of at most 50, a batch whose answer is over 4 MB halved until it fits. Only a single event over 4 MB SHALL stop the cycle with `too_large`.

#### Scenario: Event moved
- **WHEN** the user drags the event of a task from 09:00 to 14:00 the next day in their calendar app
- **THEN** after the next cycle the task is due the next day at 14:00, its history names calendar sync, and the user's devices show it after syncing

#### Scenario: Event made longer
- **WHEN** the user stretches a 30-minute event to 90 minutes
- **THEN** the task's estimate becomes 90 minutes

#### Scenario: Event deleted
- **WHEN** the user deletes the event of a task in the calendar
- **THEN** the task stays open without a due date and no event is written for it again

#### Scenario: A server without sync tokens
- **WHEN** the calendar server supports no `sync-collection`
- **THEN** changes are found from the ETag listing with the same results

#### Scenario: A calendar too large to list at once
- **WHEN** the target calendar holds so many events that listing them takes more than 4 MB, and the user moved one task's event and deleted another's
- **THEN** the cycle completes without `too_large`, the first task follows its event, the second stays open without a due date, and no answer read was over 4 MB

### Requirement: Conflicts resolve to the newest change
Each cycle SHALL read the calendar before it writes to it. When both the task and its event changed the same thing since the last cycle, the change made last SHALL win: the event's last-modified time against the task's, and a task that wins SHALL be written over the event. A write the user may not make (a viewer on a shared project) SHALL be undone in the calendar by writing the task's version back.

#### Scenario: Task changed later
- **WHEN** the event is moved to 10:00 and later, before the next cycle, the task is moved to 16:00 in OpenTodo
- **THEN** after the cycle both say 16:00

#### Scenario: Event changed later
- **WHEN** the task is moved to 16:00 and later, before the next cycle, the event is moved to 10:00
- **THEN** after the cycle both say 10:00

### Requirement: Connected calendars in Day and Week
The events of the calendars a user chose to show, and the target calendar's own events that OpenTodo did not write, SHALL be stored by the server and served and drawn read-only in Day, Week and the Plan like subscribed calendars' events, also while calendar feeds are off. They SHALL be refreshed by the sync cycle only when the calendar changed. They SHALL be read with a `calendar-query` over the store window; when its answer would be over 4 MB, the server SHALL read the two halves of the window instead, down to a day, and a day still over 4 MB by its ETags and `calendar-multiget` in batches, keeping an event that falls into several pieces once, so a calendar of any size is shown without any answer over 4 MB.

#### Scenario: A read calendar
- **WHEN** a user chooses their "Family" calendar to show
- **THEN** its events appear in Day and Week with the calendar's colour, and the device keeps them for offline display like other calendars' events

#### Scenario: A busy calendar
- **WHEN** the events of a shown calendar over the store window are more than 4 MB of iCalendar text
- **THEN** the cycle completes, every event in the window appears in Day and Week once, and no answer read was over 4 MB

### Requirement: Sync health and backoff
Each connection SHALL show its state, its last successful sync, its last error with its time and the counts of the last cycle. A failed cycle SHALL be retried after 5 minutes, doubling up to 6 hours. A refused password or a revoked Google grant SHALL stop the connection in the state `reconnect` until the user enters a new password or reconnects Google; a `403` or `405` answer to writing or deleting a task's event (a read-only app password) SHALL stop it in `reconnect` with the reason `write_refused`, worded as a password that can only read and needs write access to calendars, until the user enters a new password or chooses another calendar to write into; a target calendar that no longer exists SHALL stop it until another one is chosen; a private target SHALL stop it. `POST /api/v1/calendar-sync/connections/{id}/sync` SHALL run a cycle (with discovery) now, at most 12 times an hour per user.

#### Scenario: Password revoked
- **WHEN** the user revokes the app password at their provider
- **THEN** the next cycle stops the connection with state `reconnect`, nothing is synced, and entering a new password resumes it

#### Scenario: Sync now limit
- **WHEN** a user asks for a 13th sync within an hour
- **THEN** the response is a 429 `rate_limited` error

#### Scenario: Read-only app password
- **WHEN** the calendar answers `405` to writing a task's event, as Fastmail does for a read-only app password
- **THEN** the connection stops with state `reconnect` and reason `write_refused`, the card says the password can only read and needs write access to calendars, and entering a new password resumes it

### Requirement: Calendar sync screen
Settings → Integrations → Calendar sync SHALL show the owner switch (the owner can change it), for the owner the Google client fields and the Microsoft client fields (client id, tenant, secret, the redirect URI to register and the last refusal of the secret), and the user's connections as cards that lead with their state, the target calendar, the calendars shown, the last sync and the last error, with Sync now, Choose calendars, Reconnect, Disable or Enable, and Delete. Adding a connection SHALL offer CalDAV (server, username, app password), with a Google client Connect Google, and with a Microsoft client Connect Microsoft. Calendars SHALL be chosen with the shared picker. On a 360 px wide screen the ways to add a connection SHALL be stacked full-width buttons without horizontal scrolling.

#### Scenario: Choose after connecting
- **WHEN** a connection is created
- **THEN** the panel asks for the calendar to write tasks into and the calendars to show, and the connection stays in `choose_calendar` until one is chosen

#### Scenario: Microsoft offered
- **WHEN** a Microsoft client is complete and a member opens the panel
- **THEN** "Connect Microsoft" is offered next to "Connect CalDAV" and, when a Google client is set, "Connect Google"

#### Scenario: Microsoft not offered
- **WHEN** no Microsoft client is set
- **THEN** members see no Microsoft button and the owner sees the Microsoft client fields with a link to the guide

### Requirement: Spans as all-day events
A task of the user's task feed selection that is drawn as a span (OpenSpec `multi-day-tasks`) SHALL be written to the target calendar as one all-day event from its start date to its do-on date (`DTEND` the day after), whatever **Include tasks without a time** says. When such an event is changed in the calendar and stays all-day, its first day SHALL become the task's start and its last day the task's do-on date (time and zone kept), written as ops through the op log with device `calsync:<connection-id>`; an event changed to a timed event SHALL set the due as for any task and SHALL leave the start and the flag alone. The conflict rule of this capability SHALL apply to the start and the due together.

#### Scenario: Trip written as an all-day event
- **WHEN** a task is a span from 2026-11-03 to 2026-11-05 and the option for tasks without a time is off
- **THEN** within a cycle the target calendar holds an all-day event from 3 November to 5 November inclusive titled like the task

#### Scenario: Event moved in the calendar app
- **WHEN** the user drags that event to start on 10 November in their calendar app
- **THEN** after the next cycle the task is a span from the 10th to the 12th, and its history names calendar sync

#### Scenario: Viewer's span edited in the calendar
- **WHEN** the task belongs to a shared project the user only views and the user lengthens its event
- **THEN** the next cycle writes the task's own range back over the event and the task is unchanged

### Requirement: Microsoft client configured by the owner
The owner SHALL be able to store a Microsoft app registration's client id, client secret and tenant through `PUT /api/v1/settings/calendar-sync/microsoft`, or set them with the optional `OPENTODO_MICROSOFT_CLIENT_ID`, `OPENTODO_MICROSOFT_CLIENT_SECRET` (or `OPENTODO_MICROSOFT_CLIENT_SECRET_FILE`) and `OPENTODO_MICROSOFT_TENANT`, which then take precedence and make the fields read-only. The tenant SHALL default to `common` and SHALL be `common`, `organizations`, `consumers`, a tenant GUID or a domain name, otherwise 400 `invalid_input` naming `tenant`. The secret SHALL be stored in `<data>/secrets/calendar-sync.json` and SHALL never be returned; `GET /api/v1/settings/calendar-sync/microsoft` SHALL report the client id, the tenant, whether a secret is set, whether the values come from the environment and the redirect URI to register. Both routes SHALL be for the owner only and refused on the demo instance; changing the client SHALL need the owner's session or an admin token and SHALL be audited as `settings.changed` without the values. Without a complete client, Microsoft SHALL NOT be offered and no Microsoft host SHALL be contacted.

#### Scenario: Owner stores a client
- **WHEN** the owner sends `PUT /api/v1/settings/calendar-sync/microsoft` with a client id, a secret and no tenant
- **THEN** the response reports `tenant: "common"` and `secret_set: true` without the secret, and members' `GET /api/v1/settings/calendar-sync` reports `microsoft: true`

#### Scenario: Unauthenticated
- **WHEN** `/api/v1/settings/calendar-sync/microsoft` is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Member refused
- **WHEN** a member calls `GET /api/v1/settings/calendar-sync/microsoft`
- **THEN** the response is a 403 `forbidden` error

#### Scenario: Full token refused
- **WHEN** a full-access API token calls `PUT /api/v1/settings/calendar-sync/microsoft`
- **THEN** the response is a 403 `insufficient_scope` error and nothing changes

#### Scenario: Bad tenant
- **WHEN** the owner saves the tenant `contoso corp`
- **THEN** the response is a 400 `invalid_input` error naming `tenant` and the previous client stays

#### Scenario: Environment wins
- **WHEN** `OPENTODO_MICROSOFT_CLIENT_ID` and `OPENTODO_MICROSOFT_CLIENT_SECRET` are set
- **THEN** the GET reports `from_env: true`, the PUT answers 409 `managed_by_environment`, and Microsoft can be connected

#### Scenario: Demo instance
- **WHEN** the route is requested on a public demo instance
- **THEN** the response is a 403 `demo_restricted` error before authentication

### Requirement: Connecting Microsoft
With a Microsoft client configured, a user SHALL connect an Outlook.com or Microsoft 365 calendar through `POST /api/v1/calendar-sync/microsoft/start`, which needs a recently confirmed session and returns Microsoft's authorization address for the configured tenant with the delegated scopes `offline_access`, `User.Read`, `Calendars.ReadWrite` and `MailboxSettings.Read`, a single-use state bound to the user and the Microsoft provider, and a PKCE challenge, valid for 10 minutes. Microsoft SHALL return the browser to `GET /api/v1/calendar-sync/microsoft/callback`, which SHALL accept only the signed-in session the state belongs to, exchange the code, store the refresh token as the connection's secret, read the account's address and mailbox time zone, list the account's calendars and redirect to the Calendar sync panel with the connection in `choose_calendar`. The same flow with a connection id SHALL reconnect that connection. A refusal by Microsoft SHALL land on the panel with `denied` when the user declined, `admin_consent_required` when the user's organisation requires an administrator's approval, and `authorization_failed` otherwise. Connections remain server data, never ops, and count toward the limit of 3.

#### Scenario: Connect a personal account
- **WHEN** a user with an Outlook.com account starts the flow, consents and Microsoft redirects back with a code and the state
- **THEN** a Microsoft connection exists in the state `choose_calendar` with the account's address, the refresh token is only in the secrets file, and the browser lands on Settings → Integrations → Calendar sync

#### Scenario: Unauthenticated
- **WHEN** `POST /api/v1/calendar-sync/microsoft/start` is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Stale session
- **WHEN** a session that has not proved its identity within the fresh window calls the start route
- **THEN** the response is a 403 `reauth_required` error

#### Scenario: No client
- **WHEN** a user calls the start route while no Microsoft client is configured
- **THEN** the response is a 409 `microsoft_not_configured` error

#### Scenario: Wrong state
- **WHEN** the callback arrives with an unknown, expired, used, another user's or a Google state
- **THEN** no connection is created and the browser lands on the panel with `invalid_state`

#### Scenario: Organisation requires approval
- **WHEN** a work account's tenant does not let users consent and Microsoft returns an admin-approval error
- **THEN** no connection is created and the panel says the organisation's administrator must approve the app

#### Scenario: Fourth connection
- **WHEN** a user with 3 connections completes the flow
- **THEN** no connection is created and the panel shows `limit_reached`

### Requirement: Outlook events through Microsoft Graph
For a Microsoft connection the server SHALL run the same cycle as for CalDAV and Google, through Microsoft Graph: read before write, the same task selection and window, the same mapping of start, end, all-day state and title to the task, the same conflict rule, the same limits, and every task change as an op applied through the op log with device `calsync:<connection-id>`, so devices converge on it with their next sync and offline edits reach Outlook after the device syncs and the next cycle runs. Changes SHALL be read with a delta query per calendar over the sync window, kept as a cursor and rebuilt from a full listing when the window has moved or Microsoft no longer accepts the cursor. Each event the server creates SHALL carry an OpenTodo extended property holding the task id and a transaction id that makes a retried creation idempotent, and SHALL be addressed by an immutable id; changes and deletions SHALL use `If-Match` with the stored ETag. Only events carrying the property SHALL change tasks; other events SHALL never change and never become tasks. A zoned task SHALL be written in its zone; a floating task and an all-day task SHALL be written in the mailbox's time zone and read back in it, so its wall-clock time and date round-trip; when the mailbox zone is unknown, UTC SHALL be used and the connection card SHALL say so. For an encrypted account, events SHALL be titled "Encrypted item" with no body, and a title changed in Outlook SHALL NOT be applied.

#### Scenario: A timed task in Outlook
- **WHEN** a task is due 2026-11-03 at 09:00 in Europe/Berlin with an estimate of 45 minutes and the connection's target is the Outlook calendar "Tasks"
- **THEN** within a cycle that calendar holds an event from 09:00 to 09:45 Europe/Berlin titled like the task, carrying the OpenTodo property

#### Scenario: Event dragged in Outlook
- **WHEN** the user drags that event to 14:00 the next day in Outlook on the web
- **THEN** after the next cycle the task is due the next day at 14:00, its history names calendar sync, and the user's devices show it after syncing

#### Scenario: Floating task round-trip
- **WHEN** the mailbox time zone is Pacific Standard Time and a floating task is due at 08:30
- **THEN** the event starts at 08:30 Pacific time, and moving it to 10:00 there makes the task floating at 10:00

#### Scenario: Other events untouched
- **WHEN** the target calendar also holds the user's own meeting without the OpenTodo property
- **THEN** the meeting is never changed, never becomes a task, and is shown read-only in Day and Week

#### Scenario: Retried creation
- **WHEN** the response to an event creation is lost and the cycle creates the event again
- **THEN** Outlook holds one event for the task

#### Scenario: Concurrent change
- **WHEN** an update is answered 412 because the event changed in Outlook since it was read
- **THEN** the write is not forced, and the next cycle resolves it by the newest change

#### Scenario: Cursor expired
- **WHEN** Microsoft answers 410 to the stored delta cursor
- **THEN** the cycle rebuilds the cursor from a full listing of the window with the same results and no duplicate event

#### Scenario: Encrypted account
- **WHEN** an encrypted account's task is written to Outlook and the user renames the event there
- **THEN** the event was titled "Encrypted item" with no body, the task's title is unchanged, and a move of the event still moves the task

### Requirement: Microsoft throttling and refused credentials
A `429` or `503` answer from Microsoft SHALL end the cycle with the reason `rate_limited`, keep what the cycle already did, and delay the next attempt by at least the `Retry-After` the answer names, doubling from 5 minutes up to 6 hours. A refresh token Microsoft rejects as invalid or revoked SHALL stop the connection in `reconnect` until the user reconnects. A client secret Microsoft rejects SHALL stop every Microsoft connection with the reason `microsoft_client_refused`, SHALL be shown to the owner in the Microsoft client form, and saving a new secret SHALL clear that stop and schedule a cycle for each. A rotated refresh token SHALL be stored before the access token it came with is used. A target calendar that no longer exists SHALL stop the connection with `calendar_missing`, and one the user can no longer write with `calendar_read_only`, until another one is chosen.

#### Scenario: Throttled
- **WHEN** Graph answers 429 with `Retry-After: 120` in the middle of a cycle
- **THEN** the events written before it stay written, the connection reads `rate_limited`, and no request is made to Microsoft for that connection for at least 5 minutes

#### Scenario: Access revoked
- **WHEN** the user removes OpenTodo's access in their Microsoft account and the next cycle refreshes the token
- **THEN** the connection stops with state `reconnect`, nothing is synced, and reconnecting resumes it

#### Scenario: Client secret expired
- **WHEN** the owner's client secret expired and a cycle refreshes a token
- **THEN** every Microsoft connection stops with `microsoft_client_refused`, the owner's form says Microsoft refused the client secret, and saving a new secret resumes them within a minute

### Requirement: Connection scope
Each connection SHALL have a scope: `all` (the default, and the meaning of every connection created before scopes), `only` the chosen workspaces, projects and Inboxes, or everything `except` them. A workspace SHALL cover its projects and its Inbox, a project its sub-projects, an Inbox the tasks without a project of that workspace. The user SHALL set it in the connection's Calendars dialog (**Tasks from**: All, Only these, All except these) and through `PATCH /api/v1/calendar-sync/connections/{id}` with `scope`; every connection answer SHALL carry it. A scope SHALL hold at most 200 ids of at most 64 characters; anything else SHALL be refused with 400 `invalid_input` (field `scope`) and nothing SHALL change. A scope with nothing chosen SHALL be stored as `all`. The scope is server configuration of the connection: never an operation, never synced or exported, so it changes only while online; it never changes a task.

Only the tasks of the task feed's selection that are in the scope SHALL be written as events. A new scope SHALL make the connection due at once; the next cycles SHALL remove the events the connection wrote for tasks that left the scope, and SHALL never remove or change an event the connection did not write. Changes and deletions of an event whose task is outside the scope SHALL not be applied to the task. A scope change SHALL be recorded in `calendar_connection.updated` with `scope` among the changed settings.

#### Scenario: One calendar per workspace
- **WHEN** a user with the workspaces Personal and Work sets a connection's scope to `{"mode":"only","workspaces":["<work id>"]}`
- **THEN** the next cycle writes the dated tasks of Work's projects and Work's Inbox, and none of Personal's

#### Scenario: Scope narrowed
- **WHEN** the scope of a connection that wrote events for the projects Garden and Website becomes "All except Garden", and the target calendar also holds the user's own event "Dentist"
- **THEN** the next cycle removes the event of Garden's task, keeps Website's and "Dentist", and Garden's task keeps its date

#### Scenario: Event of a task outside the scope moved
- **WHEN** the user moves in the calendar the event of a task that left the scope before the cycle removed it
- **THEN** the task's due date and title do not change and the event is removed

#### Scenario: Invalid scope
- **WHEN** a user PATCHes a connection with `{"scope":{"mode":"some"}}`
- **THEN** the response is a 400 `invalid_input` error and the connection is unchanged

#### Scenario: Unauthenticated
- **WHEN** `PATCH /api/v1/calendar-sync/connections/{id}` with a scope is sent without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Existing connections
- **WHEN** a server with connections from before scopes upgrades
- **THEN** every connection reports `{"mode":"all"}` and writes the same tasks as before

### Requirement: A calendar per project
A connection SHALL offer to write to one calendar (the default) or to a calendar per project: the person matches projects to the account's writable calendars, and a task's event SHALL be written to the calendar of its nearest matched project (the project or one of its ancestors) or, without one, to the connection's target calendar. Moving a task to a project with another calendar SHALL move its event there. An event moved in the calendar app to another calendar SHALL be read like an event deleted from its calendar. OpenTodo SHALL never create calendars.

#### Scenario: Three projects, one connection
- **WHEN** a person matches Work, Home and Trip to the calendars of the same names in one Google connection
- **THEN** each project's dated tasks are written to its own calendar and other tasks to the target calendar

#### Scenario: Moving a task between projects
- **WHEN** a task with an event in Work's calendar is moved to Home
- **THEN** the next cycle deletes the event from Work's calendar and writes it to Home's

### Requirement: Repeating tasks marked in the calendar
An event that calendar sync writes for a repeating task (one with a repeat rule) SHALL be titled `🔁` followed by one space and the task's title, for CalDAV, Google and Microsoft connections alike. An event for a task that does not repeat SHALL keep the task's title unchanged, as SHALL every event of an encrypted account. When the server reads such an event back, it SHALL remove one leading `🔁` and the spaces after it before comparing the title or applying it to the task: an unchanged event SHALL change nothing, a renamed event SHALL give the task the new title without the marker, and an event whose marker was deleted in the calendar SHALL change nothing. When a task starts or stops repeating, its event SHALL be rewritten within a cycle. Calendar feeds and CalDAV are unchanged.

#### Scenario: A repeating task in Google Calendar
- **WHEN** the task "Water the plants", repeating every week and due Saturday at 09:00, is synced to Google Calendar
- **THEN** the event on Saturday is titled "🔁 Water the plants", and the task's title is still "Water the plants" after the next cycle

#### Scenario: Renamed in the calendar
- **WHEN** the user renames that event to "🔁 Water the garden" in the calendar
- **THEN** after the next cycle the task is titled "Water the garden"

#### Scenario: Marker deleted in the calendar
- **WHEN** the user renames that event to "Water the plants", without the marker
- **THEN** the task's title does not change

#### Scenario: A one-off task
- **WHEN** a task titled "🔁 Rotate keys" that does not repeat is synced
- **THEN** its event is titled "🔁 Rotate keys", and reading it back changes nothing

#### Scenario: A task stops repeating
- **WHEN** the repeat rule of "Water the plants" is removed
- **THEN** within a cycle its event is titled "Water the plants"

#### Scenario: Encrypted account
- **WHEN** an encrypted account syncs a repeating task
- **THEN** its event is titled "Encrypted item", with no marker

### Requirement: Edit events option
A connection SHALL have a setting `edit_events`, off by default and for every connection created before it, which lets the user change and delete the events of its calendars from OpenTodo. `PATCH /api/v1/calendar-sync/connections/{id}` SHALL accept `{"edit_events": true|false}` from a signed-in session or full token of the connection's owner, record it in the audit log as a connection update, and the connection view SHALL report it. Turning it on SHALL NOT change any event, SHALL NOT ask for a new permission and SHALL NOT make the connection sync sooner or later. Turning it off SHALL stop every event write of the connection at once and turn "Let assistants edit events" off, while writes already queued on devices are refused with `403 event_edits_off`. Deleting the connection SHALL delete the setting. The setting SHALL NOT affect how tasks are written to the target calendar.

#### Scenario: Default
- **WHEN** a user connects an account, or a server with connections from before this setting upgrades
- **THEN** every connection reports `edit_events: false` and no event of any calendar can be changed from OpenTodo

#### Scenario: Turn it on
- **WHEN** the user PATCHes `{"edit_events": true}` on their connection
- **THEN** the response reports `edit_events: true`, the audit log holds a `calendar_connection.updated` event naming `edit_events`, and the events route serves `access.update: true` for the plain events of its writable calendars

#### Scenario: Turn it off with edits queued
- **WHEN** the user turns it off while a device holds a queued edit for one of its events
- **THEN** that edit is refused with `403 event_edits_off` when the device sends it, the device restores the event and says editing is off

#### Scenario: Another user's connection
- **WHEN** a user PATCHes `edit_events` on a connection id of a different account
- **THEN** the response is a 404 `not_found` error

#### Scenario: Unauthenticated
- **WHEN** the PATCH is sent without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Invalid value
- **WHEN** a user PATCHes `{"edit_events": "yes"}`
- **THEN** the response is a 400 `invalid_input` error and the connection is unchanged

### Requirement: Assistant edits option
A connection SHALL have a second setting, `assistant_edits` ("Let assistants edit events"), off by default and for every connection created before it, which lets an AI assistant's `update_calendar_event` change the events of its calendars. `PATCH /api/v1/calendar-sync/connections/{id}` SHALL accept `{"assistant_edits": true|false}` from a signed-in session or full token of the connection's owner, record it in the audit log as a connection update, and the connection view SHALL report it. It SHALL take effect only while `edit_events` is on: turning `edit_events` off SHALL turn it off too, and turning it on while `edit_events` is off SHALL answer 400 `invalid_input` naming `assistant_edits`. It SHALL NOT affect the calendar view, the routes or the CLI, and SHALL NOT allow an assistant to delete an event. Deleting the connection SHALL delete the setting.

#### Scenario: Default off
- **WHEN** a user turns "Edit events in OpenTodo" on
- **THEN** the connection reports `assistant_edits: false` and an assistant's `update_calendar_event` on its events is refused with `assistant_edits_off`

#### Scenario: Turn it on
- **WHEN** the user PATCHes `{"assistant_edits": true}` on a connection with `edit_events` on
- **THEN** the response reports `assistant_edits: true`, the audit log holds a `calendar_connection.updated` event naming `assistant_edits`, and an agent token with writes allowed can move and rename the connection's editable events

#### Scenario: Needs edits on
- **WHEN** the user PATCHes `{"assistant_edits": true}` on a connection with `edit_events` off
- **THEN** the response is a 400 `invalid_input` error naming `assistant_edits` and the connection is unchanged

#### Scenario: Turning edits off turns it off
- **WHEN** the user PATCHes `{"edit_events": false}` on a connection with both settings on
- **THEN** the connection reports both off

#### Scenario: Unauthenticated
- **WHEN** the PATCH with `assistant_edits` is sent without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Calendar capabilities
Each calendar of a connection SHALL report `caps`, `{create, update, delete}`, derived from the permissions the account grants on that calendar: for a CalDAV or Google calendar its `current-user-privilege-set` (`bind` for create, `write-content` for update, `unbind` for delete, `write` or `all` for all three), for a Microsoft calendar its `canEdit` for all three. A calendar saved before capabilities existed SHALL be reported with all three equal to the opposite of `read_only` until it is discovered again. A calendar whose account refuses a write with 403 SHALL be reported with all three false until the next discovery. Discovery SHALL also record the account's own calendar addresses (the principal's `calendar-user-address-set`, and a Google account's email), which decide whether the account organised an event. Capabilities SHALL be served in `GET /api/v1/calendar-sync/connections` and, for shown calendars, on the managed subscriptions of the events route.

#### Scenario: Read-only calendar
- **WHEN** a Google account shares a calendar with the user as "see all event details"
- **THEN** the calendar is reported with `caps` all false and none of its events is editable from OpenTodo

#### Scenario: Delete forbidden
- **WHEN** a CalDAV calendar's privilege set holds `write-content` and `bind` but not `unbind`
- **THEN** its caps are `{create: true, update: true, delete: false}`, its events can be moved and renamed but not deleted, and the popover has no Delete

#### Scenario: Calendar saved before capabilities
- **WHEN** a server upgrades and a calendar has `read_only: false` and no caps
- **THEN** it is reported as `{create: true, update: true, delete: true}` until its next discovery

#### Scenario: The server says no
- **WHEN** the remote answers 403 to a write on a calendar reported writable
- **THEN** the write fails with `403 calendar_read_only`, the calendar's caps become all false and its events stop being draggable on the next refresh

### Requirement: Calendar colours
The person SHALL be able to choose the colour of each calendar a connection shows in Day and Week, in the connection's Calendars dialog: a palette hue, or the calendar service's own. The choice SHALL be stored with the connection on the server, SHALL be set through `PATCH /api/v1/calendar-sync/connections/{id}` with `calendar_colors` (calendar URL to `#rrggbb`, or `""` for the service's again), SHALL be listed in the connection's view, and SHALL win over the provider's colour on every sync cycle. A calendar the provider gives no colour SHALL be drawn in a palette colour picked from its address instead of grey. A colour that is not `#rrggbb`, or a URL that is not one of the connection's calendars, SHALL be answered 400 with nothing stored; a request without a session or token SHALL be answered 401.

#### Scenario: A colour that stays
- **WHEN** the person picks blue for the shown calendar "Family" whose service sends red
- **THEN** Family's events are blue in Day and Week, also after the next sync cycles

#### Scenario: Back to the service's
- **WHEN** the person chooses From the calendar for Family
- **THEN** Family is drawn red again after the next cycle

#### Scenario: Google calendars
- **WHEN** two Google calendars that the service sends without a colour are shown
- **THEN** each has a palette colour of its own

#### Scenario: Invalid colour
- **WHEN** a script PATCHes `calendar_colors` with `"blue"` for a calendar
- **THEN** the answer is 400 and no colour is stored

#### Scenario: Unauthenticated
- **WHEN** a request without credentials PATCHes `calendar_colors`
- **THEN** the answer is 401

### Requirement: A failing account shows in the calendar views
While a calendar sync connection is in the state `failed`, `reconnect` or `stopped`, the status line of Day, Week, Month, the stacked months and Today's agenda SHALL name it: "{name} hasn’t synced since {when}". `{when}` SHALL be the time of its last successful sync when that was today, and the date and time otherwise. A connection that never synced SHALL read "{name} hasn’t synced". The line SHALL open Settings → Integrations → Calendars on its calendar sync part. Placement mode SHALL take precedence over it, and it SHALL take precedence over the line about how fresh the cached calendars are. The events route SHALL give each connected calendar's entry the connection's `syncState` (absent while the connection is in any other state), `connectionName` and `syncedAt`. The device SHALL keep these with the cached calendars, so offline it SHALL show the state of the last refresh. The line SHALL disappear at the first refresh after the connection syncs again.

#### Scenario: A failing account in Day
- **WHEN** the user's Fastmail connection last synced today at 17:02 and its checks now fail
- **THEN** Day and Week read "Fastmail hasn’t synced since 17:02", and activating it opens the calendar sync settings

#### Scenario: Back in sync
- **WHEN** the connection syncs again and the calendars are refreshed
- **THEN** the line is gone

#### Scenario: Another person's connection
- **WHEN** another user's connection fails
- **THEN** the user's calendar views do not mention it, since the events route serves only the user's own connections

### Requirement: Read-only connection
A connection SHALL be able to write tasks into no calendar: choosing **None** under **Write tasks into**, or `PATCH /api/v1/calendar-sync/connections/{id}` with `{"read_only": true}`, SHALL make it read-only. A read-only connection SHALL only read: it SHALL show the calendars chosen under **Also show in Day and Week** like any connection, SHALL write no task as an event, SHALL never send a request that changes the calendar account (only GET, HEAD, OPTIONS, PROPFIND and REPORT, refused before sending otherwise), SHALL keep `edit_events` and `assistant_edits` off and refuse turning them on with 400 `invalid_input`, and a read-only app password SHALL be enough. Making a connection read-only SHALL forget which events it wrote and leave those events in the calendar, as when the target changes, and SHALL clear a `write_refused` stop. Choosing a calendar to write into SHALL end read-only; a patch with both `read_only: true` and a `target` SHALL be refused with 400 `invalid_input`. A read-only connection SHALL never be in `choose_calendar`, and every connection answer SHALL carry `read_only`. The credentials SHALL be stored and kept out of answers and logs as for every connection. The setting is server configuration of the connection, like the others: never an operation, never synced or exported, so it changes only while online, and it never changes a task.

#### Scenario: Read-only app password
- **WHEN** a user connects Fastmail with a read-only app password, chooses None under Write tasks into and their calendar "Family" to show
- **THEN** the connection reaches `ok`, Family's events appear in Day and Week, and the calendar server receives no PUT, DELETE, POST, PATCH, MOVE or PROPPATCH

#### Scenario: From a target to None
- **WHEN** a connection that wrote task events is made read-only
- **THEN** the events already written stay in the calendar, no event is written or removed by later cycles, and moving one of them no longer changes its task

#### Scenario: Event edits stay off
- **WHEN** a user PATCHes `{"edit_events": true}` on a read-only connection
- **THEN** the response is a 400 `invalid_input` error and the connection is unchanged

#### Scenario: Both at once
- **WHEN** a user PATCHes `{"read_only": true, "target": "<calendar url>"}`
- **THEN** the response is a 400 `invalid_input` error and the connection is unchanged

#### Scenario: Unauthenticated
- **WHEN** the PATCH is sent without credentials
- **THEN** the response is a 401 `unauthorized` error
