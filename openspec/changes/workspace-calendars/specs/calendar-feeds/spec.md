# Spec Delta

## ADDED Requirements

### Requirement: Sharing a subscription with a workspace
A user SHALL be able to share a subscription of theirs with one workspace they are a member of, with `workspaceId` in `POST /api/v1/calendar-feeds/subscriptions` and in `PATCH …/{id}`, where `null` takes it back, and with "Share with" at the subscription in Settings. Every member of that workspace SHALL then get its events, name and colour like those of their own subscriptions. Only the user who added it SHALL see its URL, change it, refresh it or delete it, and it SHALL count toward their limit alone. It SHALL stop being shared, and stay theirs, when they leave the workspace or the workspace is deleted. Sharing is server data like the subscription: never an operation, never synced, never exported, so it needs a connection, and the last change wins. Events that a device has cached SHALL stay readable offline and SHALL go with its next refresh once they are no longer shared. Calendars of a calendar sync connection SHALL NOT be shareable.

#### Scenario: The school calendar
- **WHEN** Alice shares her subscription "School" with the workspace Family, of which Bob is a member
- **THEN** Bob's Day and Week show School's events after their next refresh, and nobody outside Family gets them

#### Scenario: The address stays secret
- **WHEN** Bob lists the subscriptions
- **THEN** School is there with its name, its colour, the workspace and `"mine": false`, and its `url` is empty

#### Scenario: Bob cannot change it
- **WHEN** Bob changes, refreshes or deletes School
- **THEN** the response is a 403 `forbidden` error and nothing changes

#### Scenario: A workspace that is not yours
- **WHEN** a user shares a subscription with a workspace they are not a member of, or that does not exist
- **THEN** the response is a 404 `not_found` error and nothing changes

#### Scenario: Leaving
- **WHEN** Alice leaves Family or is removed from it
- **THEN** Bob no longer gets School's events, and Alice still does

#### Scenario: Unauthenticated
- **WHEN** a subscription is shared without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Shared calendars and tokens limited to workspaces
A token limited to workspaces SHALL be allowed on the subscription routes and on the events route, and SHALL only reach subscriptions that are shared with a workspace in its reach: the list and the events hold no others, also not the account's own, and no calendar of a calendar sync connection. A full token SHALL create a subscription only with a `workspaceId` in its reach, and SHALL change or delete only its account's subscriptions shared there, without moving them out of its reach. The task feed routes and the switch SHALL stay closed to it.

#### Scenario: A household app
- **WHEN** an app with Bob's token for Family reads the events of today
- **THEN** it gets School's events and none of Bob's private calendars

#### Scenario: A private subscription
- **WHEN** that token posts a subscription without `workspaceId`, or with a workspace outside its reach
- **THEN** the response is a 403 `token_restricted` error and nothing is stored

#### Scenario: Outside reads as missing
- **WHEN** that token names a subscription that is not shared with Family
- **THEN** the response is a 404 `not_found` error

## MODIFIED Requirements

### Requirement: Subscription management
A signed-in user SHALL create, list, update, enable or disable and delete their own calendar subscriptions through Settings and `GET`/`POST /api/v1/calendar-feeds/subscriptions`, `PATCH`/`DELETE /api/v1/calendar-feeds/subscriptions/{id}`. A user SHALL have at most 10 subscriptions. They SHALL see another account's only while it is shared with a workspace of theirs, and SHALL never touch it. Subscriptions are server data: never operations, never synced, never exported, so managing them needs a connection.

#### Scenario: Create a subscription
- **WHEN** a user POSTs `{"url": "webcal://calendar.example.com/team.ics", "name": "Team"}`
- **THEN** the response is 201 with the subscription, its first fetch has been attempted and its result is reported in the subscription's status

#### Scenario: Routes require authentication
- **WHEN** any `/api/v1/calendar-feeds` route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Eleventh subscription
- **WHEN** a user with 10 subscriptions posts another
- **THEN** the response is a 409 `limit_reached` error and nothing is stored

#### Scenario: Another user's subscription
- **WHEN** a user requests a subscription id that belongs to a different account
- **THEN** the response is a 404 `not_found` error

#### Scenario: Delete removes its events
- **WHEN** a user deletes a subscription
- **THEN** the response is 204 and its cached events are gone from the server and from every device after their next refresh

#### Scenario: Read token
- **WHEN** a `read` or `agent` API token creates, changes or deletes a subscription
- **THEN** the response is a 403 `insufficient_scope` error and nothing changes

### Requirement: Events served to devices
`GET /api/v1/calendar-feeds/events?from=YYYY-MM-DD&to=YYYY-MM-DD` SHALL return the occurrences of the caller's subscriptions, and of those shared with a workspace the caller is in, that overlap the range, at most 92 days wide, with start and end as `{date, time?, tz?}` values like a due, the subscription id and when the subscription was last refreshed. For an event of a connected calendar it SHALL also return `rev`, an opaque string that changes whenever the event's remote version does, and `access`, `{update, delete, reason?}`, which says whether OpenTodo may change or delete the event and, when it may not, why, and `changedBy` with the token name when an assistant changed it and the change can still be undone; the subscription of such an event SHALL carry `connectionId`, `calendarUrl`, `caps` and `editEvents`. Events of subscribed (ICS) calendars SHALL carry neither `rev` nor `access`. The route SHALL answer 400 `invalid_input` for a malformed or wider range.

#### Scenario: Week of events
- **WHEN** a device requests `from=2026-10-12&to=2026-10-18`
- **THEN** the response lists every occurrence of the user's enabled subscriptions that overlaps those days, including all-day and multi-day ones, and nothing from disabled subscriptions or from other users' that are not shared with a workspace of theirs

#### Scenario: Range too wide
- **WHEN** a device requests a range of 100 days
- **THEN** the response is a 400 `invalid_input` error naming `to`

#### Scenario: Unauthenticated
- **WHEN** the events route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Editable event of a connected calendar
- **WHEN** a connection with "Edit events in OpenTodo" on shows a writable calendar holding a single event without guests
- **THEN** the event is served with a `rev` and `access: {"update": true, "delete": true}`

#### Scenario: Locked event says why
- **WHEN** the same calendar holds a weekly event
- **THEN** that event is served with `access: {"update": false, "delete": false, "reason": "recurring"}`

#### Scenario: Subscribed calendar event
- **WHEN** the response holds an event of an ICS subscription
- **THEN** it has no `rev` and no `access`
