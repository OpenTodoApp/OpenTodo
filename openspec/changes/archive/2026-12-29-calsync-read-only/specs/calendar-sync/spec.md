## ADDED Requirements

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
