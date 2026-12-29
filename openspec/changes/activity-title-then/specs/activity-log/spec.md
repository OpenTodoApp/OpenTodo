## ADDED Requirements

### Requirement: Task title at the time of an event
Every activity event about a task (the task itself, or one of its comments or time entries) SHALL carry, when it can be known, the title the task had at the event's time, worked out only from the task's title operations; nothing new SHALL be stored and no new operation written. The title at the time SHALL be: for an event that changed the task's title, the title it gave; otherwise the title of the last title operation at or before the event's time, operations ordered by time and then device; otherwise, on a device that knows the old value of the first title operation after the event, that old value; otherwise unknown. An empty title SHALL count as unknown, and a title operation whose old value is not known SHALL give no old value. The task's current title SHALL stay available alongside it, unchanged. Offline, a device SHALL work the title at the time out from the title operations it holds, and leave it unknown when it holds none. Because the title at the time follows only from the operations, two devices holding the same title operations SHALL give every event the same title at the time, and an operation arriving late SHALL change it on the next read without any repair. A title SHALL only be taken from operations in scopes the reader can read. On an encrypted account the title at the time SHALL be decrypted on the device like the current title, and a title the device cannot decrypt SHALL be treated as unknown, with no error.

#### Scenario: Three titles
- **WHEN** a task is created as "Title 1", then renamed to "Title 2", then to "Title 3"
- **THEN** the creation event carries "Title 1", the first rename "Title 2" and the second rename "Title 3", and the current title of all three is "Title 3"

#### Scenario: A comment keeps the title of its time
- **WHEN** Bob comments on a task while it is called "Title 2", and Alice later renames it to "Title 3"
- **THEN** the comment event carries "Title 2"

#### Scenario: A rename folded into a later event
- **WHEN** a member completes a task and renames it two seconds later, so both changes fold into one event that starts before the rename
- **THEN** the event carries the new title

#### Scenario: Offline
- **WHEN** the device is offline and holds the title operations of a task renamed twice
- **THEN** each locally derived event carries the title at its time, and an event whose task's title operations the device does not hold has no title at the time and is labelled as before

#### Scenario: Trimmed history on a device
- **WHEN** a device no longer holds a task's early title operations but holds a later rename whose old value it knows
- **THEN** an event before that rename carries the rename's old value

#### Scenario: Two devices rename offline
- **WHEN** two devices rename the same task while offline and both sync
- **THEN** every device holding the same title operations gives each event the same title at the time, following the operations' order by time and then device

#### Scenario: A task moved into a shared project
- **WHEN** Alice renames a task in her personal project and then moves it into a project shared with Bob
- **THEN** Bob never receives a title from Alice's personal project; his events have the titles from the shared project's operations, or none

#### Scenario: Encrypted account
- **WHEN** the account is end-to-end encrypted and an event's title at the time is encrypted
- **THEN** the device shows it decrypted, and a title it cannot decrypt leaves the event labelled with the current title, without an error

### Requirement: Title at the time on the activity routes
`GET /api/v1/tasks/{id}/activity`, `GET /api/v1/projects/{id}/activity`, `GET /api/v1/activity` and `GET /api/v1/workspaces/{id}/activity` SHALL return, on each event about a task, an optional field `taskTitleThen` with the task's title at the event's time, read only from scopes the caller can read and left out when it is unknown; it SHALL never be filled with the current title. `taskTitle` SHALL keep returning the current title. Event ids, pages, cursors and the `more` flag SHALL be unchanged, and the routes' authentication and errors SHALL stay as specified for each of them.

#### Scenario: Renamed task in a project's activity
- **WHEN** a client requests the activity of a project with a task created as "Title 1" and renamed to "Title 2" and "Title 3"
- **THEN** the three events carry `taskTitleThen` "Title 1", "Title 2" and "Title 3", and each carries `taskTitle` "Title 3"

#### Scenario: Unknown title left out
- **WHEN** an event's task has no title operation in a scope the caller can read
- **THEN** the event has no `taskTitleThen`, and `taskTitle` is as before

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches any of the four routes
- **THEN** the response is a 401 `unauthorized` error with no event

#### Scenario: Outside the caller's scopes
- **WHEN** an authenticated user requests the activity of a project they cannot read
- **THEN** the response is a 404 `not_found` error that reveals no title
