## ADDED Requirements

### Requirement: Guests of cached events
The server SHALL keep the guests of a cached event (the name and the address of each attendee and of the organiser, without rooms and resources, at most 50, a name of at most 200 characters and an address of at most 254, without control characters) only while the person whose calendar it is has People on. After People is turned on, the next refresh of a calendar SHALL read it in full even when it has not changed; after it is turned off, the guests SHALL not be served and the next refresh SHALL delete them. `GET /api/v1/calendar-feeds/events` SHALL serve them as `guests: [{name, email}]` to that person's sessions and full-access tokens only: never to a member the calendar is shared with, to a `read` or `agent` token, or to a token limited to workspaces. They SHALL never be an operation nor part of an export.

#### Scenario: Someone who uses People
- **WHEN** a user with People on reads an event with the attendees Marco and a meeting room
- **THEN** the event has `guests` with Marco and the organiser, and not the room

#### Scenario: People off
- **WHEN** a user who never turned People on refreshes a calendar whose events have attendees
- **THEN** no guest is stored and no event has `guests`

#### Scenario: Turned on later
- **WHEN** a user turns People on and the calendar answers that it has not changed since the last read
- **THEN** the refresh asked for it without conditions and its guests are stored

#### Scenario: Turned off
- **WHEN** the user turns People off
- **THEN** the next answer has no `guests`, and the next refresh deletes the stored ones

#### Scenario: A calendar shared with a workspace
- **WHEN** a member with People on reads the events of a calendar somebody else shared with the workspace
- **THEN** its events have no `guests`

#### Scenario: An AI tool's token
- **WHEN** a `read` or an `agent` token reads the events
- **THEN** no event has `guests`

#### Scenario: Not signed in
- **WHEN** the events are requested without credentials
- **THEN** the response is a 401 `unauthorized` error
