# activity-log Specification

## Purpose
Turns the operation log into a readable history of who changed what and when, per task and per project, available on every device including offline.

## Requirements

### Requirement: Attributed operations
Every operation served to a device SHALL carry the account id of its author, stamped by the server from the authenticated submitter; a value supplied by a client SHALL be ignored. Operations written through the API SHALL be attributed to the token's account. This field is additive and devices that do not understand it SHALL keep syncing unchanged.

#### Scenario: Member's edit is attributed
- **WHEN** Bob changes a task title and Alice's device pulls the operation
- **THEN** the operation names Bob's account as its author

#### Scenario: Client cannot forge the author
- **WHEN** a device submits an operation claiming another account as author
- **THEN** the stored and served author is the submitting account

### Requirement: Activity events derived from operations
The activity log SHALL be derived only from the operation log; no separate event is written for a data change. Each operation SHALL map to an event naming the actor, the entity, the field changed, the old and new values when known, the time and the device it came from, with consecutive operations by the same actor on the same entity within a short window folded into one event.

#### Scenario: Create folded into one event
- **WHEN** a task is created, which produces one operation per field
- **THEN** the activity shows a single "created the task" event by the actor, not one per field

#### Scenario: Meaningful field changes
- **WHEN** a task is completed, rescheduled, reassigned, moved to another project or commented on
- **THEN** each appears as a distinct event wording the change, such as "completed", "moved the due date to 2026-10-12", "assigned to Bob", "commented"

#### Scenario: Completing a repeating task's occurrence
- **WHEN** a person completes an occurrence of a repeating task or habit, which writes a new occurrence record already completed
- **THEN** the record's activity shows "completed" by that person at that time, not "created the task"; a record written without a completion (an occurrence moved alone) still reads as created

### Requirement: Public link operations form their own events
Operations written through a public link (device `public:<link-id>`, OpenSpec `public-links`) SHALL form their own events, attributed to the link and never folded into the creator's events. Operations written through a task page (device `page:<page-id>`, OpenSpec change `task-pages`) SHALL likewise form their own events, attributed to the page and the guest's typed name, never folded into the publisher's events.

#### Scenario: Public tick next to the creator's edit
- **WHEN** the link creator reschedules a task and, two seconds later, a guest completes it through the link
- **THEN** the activity shows two events: "rescheduled" by the creator and "completed" by the public link, with the second carrying device `public:<link-id>`

#### Scenario: Task page tick next to the publisher's edit
- **WHEN** the publisher renames a task and, a second later, a guest ticks one of its subtasks through its task page
- **THEN** the activity shows "renamed" by the publisher and "completed" by the guest through the task page, with device `page:<page-id>`

### Requirement: Activity derivation matches on server and device
Derivation SHALL give the same result on the server and on a device holding the same operations.

#### Scenario: Same result on server and device
- **WHEN** a device holding the same operations as the server derives the events of that task
- **THEN** it derives the same two events with the same ids

### Requirement: Per-task activity
The task detail panel SHALL show the task's activity in its timeline (`web-app` "Task timeline") in time order, oldest first, among the comment threads, which take the place of comment events, built from the operations already in local storage so it is available offline, and extended with older history from the server when online and more exists.

#### Scenario: Offline history
- **WHEN** the user opens a task's detail panel without a network
- **THEN** the activity list shows every event derived from operations the device has received, including the user's own unsent changes marked as pending

#### Scenario: Older history on demand
- **WHEN** the user asks for more at the end of the list while online
- **THEN** older events are fetched from the server and appended without duplicates

#### Scenario: Comment events are compact
- **WHEN** Bob commented on the task an hour ago
- **THEN** the timeline shows Bob's comment once, as its thread at its time, and no separate "Bob commented" line

### Requirement: Per-project activity
Each project SHALL have an activity view listing events across its tasks and the project itself, newest first, filterable by actor and by event kind. For shared projects it SHALL include every member's changes; for personal projects it SHALL cover the user's own devices and API writes.

#### Scenario: Shared project activity
- **WHEN** three members change tasks in a shared project and Alice opens its activity view
- **THEN** she sees all three members' events with names and times, newest first

#### Scenario: Filter by actor
- **WHEN** Alice filters the view to Bob
- **THEN** only Bob's events are listed and the filter is reachable with the keyboard

### Requirement: Activity routes
`GET /api/v1/tasks/{id}/activity` and `GET /api/v1/projects/{id}/activity` SHALL return events newest first with cursor pagination, derived from operations in scopes the caller is a member of. Both SHALL require authentication and SHALL return 404 for entities outside the caller's scopes.

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches an activity route
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Project outside the caller's scopes
- **WHEN** an authenticated user requests the activity of a project they cannot read
- **THEN** the response is a 404 `not_found` error that does not reveal the project's existence

#### Scenario: Pagination
- **WHEN** a project has more events than one page
- **THEN** the response includes a cursor and the next request with that cursor returns the following page with no overlap

### Requirement: Local activity retention
A device SHALL keep derived events for recent history locally with a bounded size per project, dropping the oldest first, so offline storage stays small; the server SHALL keep the full history for as long as the operation log exists. Retention never affects convergence because events are derived, not synced.

#### Scenario: Bounded local storage
- **WHEN** a project accumulates more events than the local bound
- **THEN** the oldest local events are discarded and the server still serves them on request

### Requirement: Grouped activity runs
Consecutive events by the same actor on the same task within ten minutes of each other SHALL be shown as one run summarising what changed ("You changed the due date and priority"), expandable to the individual events with their values. Each run and event SHALL show the actor's avatar initials, an icon for the kind of change, and a relative time with the absolute time in the user's format on hover and focus. Grouping SHALL be presentation only and SHALL NOT change the events.

#### Scenario: Burst of edits
- **WHEN** the user changed a task's title, due date and priority within two minutes
- **THEN** the timeline shows one run "You renamed the task and changed the due date and priority" that expands to three events

#### Scenario: Different actors are not merged
- **WHEN** Alice changes the due date and Bob changes the priority a minute later
- **THEN** two separate entries are shown

#### Scenario: Pending inside a run
- **WHEN** one of the events in a run comes from an unsent local change
- **THEN** the run is marked pending until the change is acknowledged by the server

### Requirement: Dependency events
A change of a task's `blocked_by` SHALL be an event of kind `dependencies`, carrying the old and new lists, derived identically on the server and on the device and folded with the actor's other operations on the task within the usual window. It SHALL be classified after completion, deletion, due, assignee and project changes, so a batch that also moves the task is still a "moved" event.

#### Scenario: Blockers added
- **WHEN** Alice makes "Book flights" blocked by "Confirm dates"
- **THEN** the task's activity shows one `dependencies` event by Alice from an empty list to `["<id of Confirm dates>"]`, offline as well as from the server

#### Scenario: Same derivation on both sides
- **WHEN** the shared fixture holds a batch that sets `blocked_by` and the title within the window
- **THEN** the server and the device both derive a single `dependencies` event listing both changes

### Requirement: Rule operations form their own events
Operations written by a rule (device `rule:<rule-id>`, OpenSpec `automation-rules`) SHALL form their own events, attributed to the rule and never folded into the user's own events, derived identically on the server and on a device holding the same operations.

#### Scenario: Rule change next to the user's edit
- **WHEN** the user adds the label waiting to a task and, within the same minute, the rule "Waiting" moves the task to the Waiting section
- **THEN** the activity shows two events: "added the label waiting" by the user and "moved to Waiting" by the rule, with the second carrying device `rule:<rule-id>`

#### Scenario: Same derivation on both sides
- **WHEN** the shared fixture holds a user batch followed by a rule batch on the same task
- **THEN** the server and the device both derive the same two events with the same ids

### Requirement: Reactions and note mentions form no event
Operations on a comment's reaction fields SHALL form no activity event, and a change of a task's `note_mentions` SHALL fold into the note edit it accompanies rather than form an event of its own, on the server and on the device alike, so the activity log stays about changes to the work and the shared fixture pins both behaviours.

#### Scenario: Reaction leaves no trace in activity
- **WHEN** Bob reacts with a heart to Alice's comment
- **THEN** the task's activity and the project feed show no new event, and the comment shows the reaction

#### Scenario: Mention in a note is one edit
- **WHEN** Alice edits a note and mentions Bob in it
- **THEN** the activity shows one "edited the notes" event by Alice, and nothing about the mention list

### Requirement: Workspace activity
Each workspace SHALL have an Activity page, opened from the workspace's menu (no new sidebar destination), at `/workspaces/<id>/activity`. It SHALL list the events of every project of the workspace the user can read, personal and shared, and of the workspace's Inbox, with every actor's changes including the user's own, newest first and grouped by day, in the layout of a project's activity view. It SHALL be filterable by a date range (from and to, both optional, inclusive days in the viewer's time zone), by several kinds at once (an event is listed when it has any chosen kind), by project and by actor. The filters SHALL be remembered on the device for that workspace and restored when the page opens again. The page SHALL show the locally retained events offline and SHALL load the rest from the server when online, without duplicates. Opening it SHALL not mark anything seen and SHALL not change any unread count.

#### Scenario: A week's retrospective
- **WHEN** the workspace Work has the personal project Planning and the shared project Website, and the user sets the range 10–16 November and the kinds Completed and Commented
- **THEN** the page lists every completion and comment in both projects in that week, by the user and by others, newest first

#### Scenario: Several kinds at once
- **WHEN** the user chooses Commented, Completed, Rescheduled and Time tracked
- **THEN** an event of any of the four kinds is listed, and events of other kinds are not

#### Scenario: Remembered on the device
- **WHEN** the user chose a range and two kinds, closes the app and opens the page again on the same device
- **THEN** the same range and kinds are applied, and another device opens with its own choice

#### Scenario: Offline
- **WHEN** the device is offline and the user opens the page
- **THEN** the locally retained events of the workspace are listed with the filters applied, and no error is shown

### Requirement: Time tracking in activity
Creating a time entry, and ending a running one, SHALL be an activity event of kind `time_tracked` on the entry's task, naming the actor and the minutes tracked (rounded to whole minutes), derived alike on the server and on the device and pinned by the shared activity fixture. Editing or deleting an entry SHALL be an event of kind `time_changed`. Neither SHALL name the entry's note, so an encrypted note never reaches an event. Both SHALL belong to the feed category `time`.

#### Scenario: Timer stopped
- **WHEN** Bob stops a timer on "Fix the login page" after 42 minutes in a shared project
- **THEN** the task's and the project's activity list "Bob tracked 42 min", and the workspace Activity lists it under Time tracked

### Requirement: Workspace activity route
`GET /api/v1/workspaces/{id}/activity` SHALL return the events of every project of that workspace and of its Inbox in scopes the caller belongs to, newest first, with the same cursor pagination as the other activity routes and the optional filters `from` and `to` (Unix ms, inclusive), `kind` (one or more feed categories, comma-separated, any of them), `project` (one or more project ids, comma-separated) and `actor`. It SHALL require authentication, SHALL answer 404 for a workspace the caller does not belong to, and SHALL never include an event from a scope the caller does not belong to, whatever the filters. Pages SHALL read only what they need, as the feed route does.

#### Scenario: Anonymous request
- **WHEN** a request without credentials reaches the route
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Another person's workspace
- **WHEN** Alice requests the activity of a workspace she does not belong to
- **THEN** the response is a 404 `not_found` error that does not reveal it

#### Scenario: Invalid filter
- **WHEN** the request carries `kind=finished` or `from` after `to`
- **THEN** the response is a 400 `invalid_input` error naming the field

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
