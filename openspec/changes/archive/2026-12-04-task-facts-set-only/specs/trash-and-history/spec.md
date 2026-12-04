# Spec Delta

## MODIFIED Requirements

### Requirement: Revision history
The API SHALL expose `GET /api/v1/tasks/{id}/history` and `GET /api/v1/projects/{id}/history`, requiring authentication, returning the entity's operations ordered by timestamp with field, value, timestamp and device, including operations that lost under last-writer-wins, except the superseded note versions that compaction removed (OpenSpec `op-log-compaction`): for edits received more than 30 days ago the note keeps one revision per calendar day in UTC. The client SHALL show this as a list of versions in the History tab of the detail panel, newest first, and above the first note revision older than 30 days it SHALL say in one muted line that older note versions are kept one per day (UTC); when offline it SHALL state that history needs a connection and show nothing stale.

#### Scenario: Timeline of changes
- **WHEN** a task was created on a laptop, retitled on a phone and rescheduled through the API, and the user opens its history online
- **THEN** three versions are listed in time order: the creation as one line naming who created the task, then the rename with the device label "phone" and the reschedule with "API", each with the old and new values

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials asks for a task's history
- **THEN** the response is 401 `unauthorized`

#### Scenario: Unknown or foreign entity
- **WHEN** an authenticated user asks for the history of an id that does not exist for their account
- **THEN** the response is 404 `not_found`

#### Scenario: Offline history tab
- **WHEN** the user opens the History tab without a network
- **THEN** the tab states that history needs a connection to the server and lists no versions

#### Scenario: Thinned note history
- **WHEN** a task's note was edited 40 times on 2 September and 5 times yesterday, compaction ran, and the user opens the task's history
- **THEN** 2 September shows one note revision, the line saying older note versions are kept one per day (UTC) is shown once above the older revisions, and yesterday shows all 5

### Requirement: Readable versions
Each version SHALL group the change sets of one author and device made within five minutes of each other, and SHALL show the author's avatar initials or the device label, a relative time with the absolute time in the user's format on hover and focus, and a one-line human summary of what changed. The version that created the task SHALL be one line, "Created by" and the author ("Created by you" for the viewer) with the relative time, which does not expand and lists none of the values the task was created with. Bookkeeping fields (the list position, the creation time, who completed the task) SHALL never be shown, and a version that changed only those SHALL NOT be listed.

#### Scenario: Summary line
- **WHEN** a version renamed a task and moved its due date
- **THEN** the collapsed version reads "Renamed and rescheduled" with the author and time

#### Scenario: Bursts are grouped
- **WHEN** the same user on the same phone changed the title and, two minutes later, the priority
- **THEN** the History tab shows one version containing both changes

#### Scenario: Creation is one line
- **WHEN** Ana created a task with a title, an estimate and a project, and the user opens its history
- **THEN** the oldest version reads "Created by Ana · 2 h ago", cannot be expanded, and no Position, Created at or Restore this value is shown for it

#### Scenario: A reorder
- **WHEN** the only change to a task since it was created moved it in its list
- **THEN** the history lists the creation line alone

### Requirement: Readable field changes
Expanding a version SHALL show each field change with the old value struck through and the new value emphasised, formatted the way the panel shows them for due dates, priorities, labels, projects, sections, parents and assignees, each restorable change with "Restore this value". Changes that lost under last-writer-wins SHALL be marked "not applied" and remain restorable. The version that created the task SHALL offer no restore (see "Readable versions").

#### Scenario: Readable values
- **WHEN** the user expands a version that changed priority from 4 to 1 and the project from Inbox to "Work"
- **THEN** the changes read "Priority None → P1" and "Project Inbox → Work", not raw numbers or ids

#### Scenario: Lost change
- **WHEN** a version contains a change that lost under last-writer-wins
- **THEN** that change is shown muted with the label "not applied" and still offers "Restore this value", so the lost value can be recovered
