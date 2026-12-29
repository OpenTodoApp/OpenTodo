# task-management Specification

## Purpose
Defines the task entity and its lifecycle: capture, editing of its fields, prioritisation, scheduling with floating dates, completion and deletion.

## Requirements

### Requirement: Task fields
A task SHALL have a title, description, optional project, priority 1 (highest) to 4 (lowest, default), optional due date, labels, optional assignee, sort position, creation time, optional completion and deletion times, an optional opaque `ical_extra` text of calendar properties the app does not model, and an additive `workspace_id` that places a task without a project in a workspace's Inbox (absent or null means the default workspace; ignored while the task has a project, whose workspace it then follows). Fields without an interface yet SHALL still be stored and synced. Every field SHALL be editable offline and converge by per-field last-writer-wins.

#### Scenario: Default values on creation
- **WHEN** a task is created with only a title
- **THEN** it has priority 4, no project (the Inbox of the workspace it was created in), no due date, no assignee, empty description and labels, no `ical_extra`, and is neither completed nor deleted

#### Scenario: Invalid field values
- **WHEN** a client submits a priority outside 1 to 4, a non-string title, or a due date that is not `YYYY-MM-DD` with an optional `HH:MM` time
- **THEN** the write is rejected as invalid and no field changes

#### Scenario: Opaque field survives offline edits
- **WHEN** a task carries `ical_extra` and a device edits the task's title while offline, then syncs
- **THEN** the task keeps its `ical_extra` value and the new title on every device

#### Scenario: Workspace of a task with a project
- **WHEN** a task carries `workspace_id` of "Personal" and is in the project "Website" of "Work"
- **THEN** every view treats it as a task of Work, and no client rewrites its `workspace_id`

#### Scenario: Invalid workspace value
- **WHEN** a client submits a `workspace_id` that is not a string or null
- **THEN** the write is rejected as invalid and the task is unchanged

### Requirement: Custom field values of a task
A task SHALL have a `fields` map of custom field values keyed by definition id (OpenSpec `custom-fields`), empty on creation. Every entry SHALL be its own field: editable offline and converging by per-field last-writer-wins. An entry that is an object or an array SHALL be rejected as invalid.

#### Scenario: Empty on creation
- **WHEN** a task is created with only a title
- **THEN** its `fields` map is empty

#### Scenario: Invalid entry
- **WHEN** a client submits a `fields` entry that is an object or an array
- **THEN** the write is rejected as invalid and no field changes

#### Scenario: Field entries are independent operations
- **WHEN** a device sets the task's "Cost" entry while another device renames the task offline, and both sync
- **THEN** every device shows the new title and the new Cost, because each is its own operation

### Requirement: Habit fields
A task SHALL also have a boolean `habit` flag, default false, and an occurrence record of a habit SHALL carry a boolean `skipped` marker, default false (OpenSpec `habits`). Both SHALL be stored and synced like every task field, SHALL converge by per-field last-writer-wins, and SHALL be rejected when the value is not a boolean.

#### Scenario: Habit defaults on creation
- **WHEN** a task is created with only a title
- **THEN** it is not a habit and is not skipped

#### Scenario: Invalid habit values
- **WHEN** a client submits a non-boolean `habit` or `skipped`
- **THEN** the write is rejected as invalid and no field changes

#### Scenario: Older client keeps the flags
- **WHEN** a device running a build without habits edits the title of a habit and syncs
- **THEN** the task keeps `habit` true on every device, because each field is its own operation

### Requirement: Quick capture
The client SHALL offer a single-line quick-add input in every task view that creates a task on Enter and stays focused for the next entry. The line SHALL be parsed for attributes as defined by the natural-language-capture capability. The new task SHALL inherit the view's context (project, Today's date, Upcoming's tomorrow) for every attribute the line does not set.

#### Scenario: Capture in a project
- **WHEN** the user types a title in a project view and presses Enter
- **THEN** a task with that title appears in that project immediately, with no network round trip

#### Scenario: Capture in Today
- **WHEN** the user adds a task from the Today view
- **THEN** the task is due today

#### Scenario: Explicit token overrides the view
- **WHEN** the user is in the Today view and enters `Plan trip next Monday #travel`
- **THEN** the task is due next Monday and filed in "Travel", not today in the Inbox

#### Scenario: Input stays ready
- **WHEN** a parsed task is created
- **THEN** the input is cleared, all chips are gone and focus remains in the input

### Requirement: Edit task fields
The user SHALL be able to change a task's title, description, project, priority, due date and due time from the task page (see `web-app` "Task page"). Each change SHALL be applied locally at once and recorded as an operation for sync.

#### Scenario: Change priority with the keyboard
- **WHEN** a task is selected in a list and the user presses `1`, `2`, `3` or `4`
- **THEN** the task's priority becomes that value

#### Scenario: Clear a due date
- **WHEN** the user clears the due date of a scheduled task
- **THEN** the task has no due date and leaves the Today and Upcoming views

### Requirement: Floating due dates
Due dates SHALL be floating by default: a calendar date with an optional wall-clock time and no time zone, meaning the same calendar day and clock time wherever the task is viewed. A due with a time MAY instead be zoned by naming a time zone, in which case it denotes one instant (see "Zoned due times"). "Today" SHALL be evaluated in the viewer's local time zone for both kinds.

#### Scenario: Same date on every device
- **WHEN** a task is due on `2026-10-11` and is viewed from devices in different time zones
- **THEN** every device shows it due on the 11th of October

#### Scenario: Floating time stays put
- **WHEN** a floating task due at `09:00` is viewed from devices in different time zones
- **THEN** every device shows `09:00`

#### Scenario: Default is floating
- **WHEN** a task is created with a due date and time from quick add or the detail panel without touching the zone option
- **THEN** the due is floating and carries no time zone

### Requirement: Complete and reopen
A task SHALL be completable and reopenable from the list, the detail panel and the keyboard. Completing a task without a recurrence rule SHALL record the completion time and remove the task from open views without deleting it. Completing a task with a recurrence rule SHALL record a completed occurrence and move the task to its next occurrence, unless the rule's end condition is reached, in which case it completes like any other task. All of this SHALL work offline and converge across devices.

#### Scenario: Complete from the list
- **WHEN** the user clicks the circle of an open task or presses `c` with it selected
- **THEN** the task gains a completion time, disappears from the current open view and appears in Completed

#### Scenario: Reopen
- **WHEN** the user reopens a completed task
- **THEN** the completion time is cleared and the task returns to its project or Inbox

#### Scenario: Complete a recurring task
- **WHEN** the user completes a task with `every day` due today
- **THEN** a completed entry for today appears in Completed and the task stays open, due tomorrow, keeping its rule

#### Scenario: Reopen a completed occurrence
- **WHEN** the user reopens a completed occurrence of a series
- **THEN** that occurrence becomes a standalone open task with its original due date, and the series is not moved back

#### Scenario: Complete the same occurrence on two devices offline
- **WHEN** two devices complete the same occurrence without a network and later sync
- **THEN** Completed shows that occurrence once and the series is due on the same next occurrence on both devices

### Requirement: Soft delete
Deleting a task SHALL set a deletion time rather than removing data. Deleted tasks SHALL be hidden from all views except the Trash and from list endpoints, SHALL remain in the export, SHALL stay deleted on every device after sync, and SHALL be restorable from the Trash until purged.

#### Scenario: Delete syncs as a tombstone
- **WHEN** a task is deleted on one device while another device edits its title offline
- **THEN** after both devices sync, the task is deleted on both and the title edit does not resurrect it

#### Scenario: Deleted task is only visible in the Trash
- **WHEN** a task is deleted
- **THEN** it is absent from Inbox, Today, Upcoming, Completed, project and filter views and present in the Trash

### Requirement: Duration estimate
A task SHALL have an optional duration estimate `estimate_minutes`, a positive integer number of minutes or null (default). It SHALL be stored, validated, exported and synced as a field under the same last-writer-wins rule as every other task field, SHALL be settable offline, and SHALL be shown on the task row when present.

#### Scenario: Estimate from quick add
- **WHEN** a task is created from the line `Write report +45m`
- **THEN** the task has `estimate_minutes` 45 and the row shows `45m`

#### Scenario: Invalid estimate rejected
- **WHEN** a client submits `estimate_minutes` of 0, a negative number, a non-integer or a string
- **THEN** the write is rejected as invalid and no field changes

#### Scenario: Older client ignores the field
- **WHEN** a device running a client without estimate support receives an operation for `estimate_minutes`
- **THEN** the operation is stored and forwarded unchanged and the device otherwise behaves normally

### Requirement: Zoned due times
A due value MAY carry a `tz` naming an IANA time zone together with a time. Such a due SHALL denote the instant at that wall-clock time in that zone on that date. It SHALL be stored and synced inside the existing `due` field as one value, editable offline, converging by last-writer-wins with any other due edit, so date, time and zone never come from different edits.

#### Scenario: Set a zoned time offline
- **WHEN** the device is offline and the user fixes a task to `09:00 Europe/Berlin`
- **THEN** the task shows the zoned time immediately and the value is uploaded on the next successful sync

#### Scenario: Concurrent floating and zoned edits
- **WHEN** device A sets a floating `10:00` and device B sets `10:00 America/New_York` on the same task offline, and both sync
- **THEN** every device shows the whole due value from the edit with the greater timestamp, never a floating date with the other device's zone

#### Scenario: Zone without time
- **WHEN** a client submits a due with `tz` but no `time`, or with a zone name the server does not know
- **THEN** the write is rejected as invalid and the due is unchanged

### Requirement: Display in the viewer's zone
A zoned due SHALL be shown converted to the viewer's local time zone in every list, heading, sort order and date grouping. When the task's zone differs from the viewer's, the original wall time and zone SHALL be shown as a hint. Conversion SHALL happen on the device from local data and SHALL not require the network.

#### Scenario: Viewed from another zone
- **WHEN** a task due `09:00 Europe/Berlin` on the 11th is viewed from Los Angeles
- **THEN** it is listed on the 11th at `00:00` with the hint `09:00 Berlin`, and sorts before a floating task due at `08:00` that day

#### Scenario: Crosses midnight
- **WHEN** a task due `02:00 Asia/Tokyo` on the 12th is viewed from Berlin
- **THEN** it appears under the 11th at `19:00` in Today or Upcoming, and the hint shows the 12th in Tokyo

#### Scenario: Same zone as the viewer
- **WHEN** the task's zone equals the viewer's zone
- **THEN** no hint is shown and the row looks like a floating timed task

### Requirement: Daylight-saving transitions
A zoned due SHALL be interpreted with the zone's rules in force on its date, so the instant follows daylight-saving changes and future rule updates. A wall time that does not exist on that date SHALL resolve to the first valid instant after the gap; a wall time that occurs twice SHALL resolve to its first occurrence.

#### Scenario: Spring-forward gap
- **WHEN** a task is due `02:30 Europe/Berlin` on a day when clocks jump from 02:00 to 03:00
- **THEN** it is treated as `03:00` that day and a viewer in London sees `02:00`

#### Scenario: Across a transition between zones
- **WHEN** a task due `09:00 Europe/Berlin` is viewed from New York one week before and one week after Europe's clock change, while America's has not changed yet
- **THEN** the displayed local time differs by one hour between the two weeks

### Requirement: Convert between floating and zoned
The detail panel SHALL offer a keyboard-reachable toggle to fix a timed due to a zone or release it. Fixing SHALL keep the displayed date and time and set the viewer's zone. Releasing SHALL keep the date and time as currently displayed in the viewer's zone and drop the zone. A due without a time SHALL not be fixable and SHALL stay floating. The conversion SHALL be one ordinary due edit, applied locally first.

#### Scenario: Fix to my zone
- **WHEN** a Berlin user fixes a floating task due `09:00`
- **THEN** the due becomes `09:00 Europe/Berlin` and the row still reads `09:00`

#### Scenario: Release in another zone
- **WHEN** a Los Angeles user releases a task due `09:00 Europe/Berlin` that they see at `00:00`
- **THEN** the due becomes floating `00:00` on the displayed date and the hint disappears

#### Scenario: Clear the time of a zoned due
- **WHEN** the user clears the time of a zoned task
- **THEN** the zone is dropped as well and the task becomes a floating date

#### Scenario: Toggle with the keyboard
- **WHEN** the panel of a timed floating task is open and the user presses `z` outside a text field
- **THEN** the due is fixed to the viewer's zone, and pressing `z` again releases it

### Requirement: Zoned due sync and API format
The sync and REST representation of a zoned due SHALL be the existing `due` object with the additional `tz` key, nothing else changed; servers and clients that do not know `tz` SHALL store and forward the value untouched. Export SHALL include `tz`. The REST collection SHALL accept and return the same shape and SHALL reject invalid combinations with `invalid_input`.

#### Scenario: Pass-through on an older device
- **WHEN** a client that predates this change receives a zoned due and later edits the task's title
- **THEN** the due value, including `tz`, is unchanged after sync

#### Scenario: Create via the API
- **WHEN** a script POSTs a task with `{"due":{"date":"2026-10-11","time":"09:00","tz":"Europe/Berlin"}}` with a bearer token
- **THEN** the response is 201 with the same due value, and devices show it converted to their zone after sync

#### Scenario: Invalid via the API
- **WHEN** a script PATCHes a task with `{"due":{"date":"2026-10-11","tz":"Europe/Berlin"}}`
- **THEN** the response is 400 with code `invalid_input` and the task is unchanged

### Requirement: Zone control
A due fixed to a zone SHALL read its zone's city as a suffix of the Do on part ("Tomorrow 09:00 · New York"); a floating due SHALL show no zone at rest. The Do on segment of the When popover SHALL hold the zone control reading "Floating" or the zone's city and current UTC offset. Opening it SHALL explain both modes in one sentence each, offer "Fix to my zone" or "Make floating", and offer a searchable list of all IANA zones with the viewer's zone and recently used zones first. Without a time the control SHALL be disabled with the reason stated inside the segment only.

#### Scenario: Read the mode at a glance
- **WHEN** a task is due `09:00 America/New_York`
- **THEN** the Do on part reads the local time and "· New York", and the zone control in the Do on segment reads "New York · UTC−4" (or −5 in winter)

#### Scenario: Floating at rest
- **WHEN** a task has a floating due with a time
- **THEN** the Do on part shows no zone suffix, and the Do on segment's zone control reads "Floating"

#### Scenario: No time set
- **WHEN** the task has a due date without a time
- **THEN** the panel shows no zone text at rest, and in the Do on segment the zone control is disabled and states that a time is needed to fix a zone

### Requirement: Fix a due to any zone
Choosing a zone from the zone control SHALL keep the wall-clock date and time currently entered and set that zone, so the due means that clock time in the chosen zone; choosing a different zone for an already zoned due SHALL likewise keep its wall-clock time. Before confirming, the control SHALL preview how the due reads in the viewer's zone. While a due is fixed to a zone other than the viewer's, the Do on segment of the task panel SHALL show and edit the due's date and time in that zone (its stored wall-clock date and time), and the time line SHALL show the same moment in the viewer's zone as a hint ("03:00 your time", with the date when it differs); a typed date or time there SHALL mean that zone's clock. Lists, headings and the panel's summary SHALL keep showing the viewer's time ("Display in the viewer's zone"). For a floating due, or one fixed to the viewer's own zone, the fields SHALL read as before and show no hint. The change SHALL be one ordinary due edit, applied locally first, working offline and converging like any due edit.

#### Scenario: Meeting in another city
- **WHEN** a Berlin user with a floating due `15:00` on 2026-11-02 picks "America/New_York"
- **THEN** the due becomes `15:00 America/New_York`, the preview and the row show `21:00` for the Berlin user, and the hint names New York

#### Scenario: Offline zone change converges
- **WHEN** one device changes a due's zone offline while another edits its time, and both sync
- **THEN** both devices end with the due value written with the greater timestamp

#### Scenario: Recently used zone
- **WHEN** the user picked "Asia/Tokyo" on a previous task and opens the zone control of another task
- **THEN** "Tokyo" is listed right after the viewer's own zone

#### Scenario: Edit the time in the task's zone
- **WHEN** a Madrid user has a due `20:00 America/Mexico_City` on 2026-11-20 and opens the Do on segment
- **THEN** the time field reads `20:00`, the date reads 2026-11-20 and the hint reads `03:00 (21 Nov) your time`; typing `21:00` stores `21:00 America/Mexico_City`

#### Scenario: Zone first, time second
- **WHEN** a Madrid user fixes a floating `09:00` due to "America/Mexico_City" and then types `20:00` in the time field
- **THEN** the due becomes `20:00 America/Mexico_City`, and the row shows `03:00` the next day for the Madrid user

### Requirement: Who completed a task
A task SHALL record in `completed_by` the account id of whoever completed it, or null when unknown. Every write that completes a task SHALL set it in the same batch as the completion time, and every reopen SHALL clear it. Server writes on a user's behalf SHALL set it to that user; public link ticks SHALL record null. It SHALL be an ordinary, unencrypted task field: written offline, synced, converged by last-writer-wins with the completion time, and exported.

#### Scenario: Completed on a device
- **WHEN** a signed-in user completes a task while offline and the device later syncs
- **THEN** the task has `completed_by` set to that user's id on every device and in `GET /api/v1/tasks/{id}`

#### Scenario: Reopen clears it
- **WHEN** the user reopens a completed task
- **THEN** `completed_at` and `completed_by` are both null

#### Scenario: Recurring occurrence
- **WHEN** a user completes a task with `every day`
- **THEN** the completed occurrence record carries `completed_by` with that user's id and the series stays open without it

#### Scenario: Completed through the API
- **WHEN** a script PATCHes `{"completed_at": 1760264400000}` with a user's token
- **THEN** the stored task has `completed_by` set to that user's id

#### Scenario: Concurrent completions converge
- **WHEN** two members complete the same task on two devices while offline and both sync
- **THEN** every device shows the same `completed_at` and the `completed_by` written in the same batch as it

### Requirement: Task origin
A task SHALL have an optional `origin`: where it came from, as one value `{kind, provider?, id?, url?, title?}` with `kind` one of `url`, `email`, `issue`, `import`, `obsidian`, `note`, `form`. The default SHALL be none. It SHALL be stored, synced and converge by last-writer-wins as one whole value, like `due`: two devices that set it concurrently end with one of the two origins on every device, never a mix. It SHALL be set and removed offline and survive edits to any other field. An `email` origin MAY carry a `url` and a `provider` when it comes from a message open in a web mail client (`gmail`, `outlook`): it then opens that message, while an `email` origin without a `url` (email to task) has no link to open. An `obsidian` origin names a note in an Obsidian vault: its `id` is the note's vault-relative path, its `url` the Obsidian link that opens that note, and its chip reads the note's name (the `title` when set, else the last segment of `id` without `.md`) with a note icon. A `form` origin marks a desk request a request form created (OpenSpec `desk-forms`): its `id` is the form's id and its `title` the form's name, which its chip reads. A `note` origin names a standalone note in this app: its `id` is the note's id and its `title` the note's title when the task was made; its chip reads the `title` (else "Note") with a note icon, in a task row the icon alone with the title as its tooltip and accessible name, and opens the note in the app when the note is on the device and not in the Trash, and otherwise says the note is no longer here. A client that does not know a kind SHALL show the origin's `id` without a link and keep the value unchanged.

#### Scenario: Default on creation
- **WHEN** a task is created with only a title
- **THEN** it has no origin, and its export and API representation carry `origin: null`

#### Scenario: Concurrent origins converge whole
- **WHEN** one offline device sets `{kind: "url", url: "https://a.example/x"}` and another sets `{kind: "issue", provider: "github", id: "o/r#7", url: "https://github.com/o/r/issues/7"}` on the same task, and both sync
- **THEN** every device shows the same one of the two origins, with all of its members from the same write

#### Scenario: Origin survives other edits
- **WHEN** a task with an origin is retitled and rescheduled on another device while this one is offline, then both sync
- **THEN** the task keeps its origin and takes the new title and date on every device

#### Scenario: Web mail origin
- **WHEN** a task carries `{kind: "email", provider: "gmail", id: "18f2c3", url: "https://mail.google.com/mail/u/0/#inbox/18f2c3", title: "Boiler service quote"}`
- **THEN** every device shows an origin chip reading "Gmail" with the title as its tooltip that opens the message in a new tab, and `origin: gmail` lists the task in a filter

#### Scenario: Email origin without a link
- **WHEN** a task carries `{kind: "email", id: "<a1@mail.example>"}`
- **THEN** the chip reads "Email" and has no link to open, as before

#### Scenario: Obsidian origin
- **WHEN** a task carries `{kind: "obsidian", id: "Daily/2026-10-29.md", url: "obsidian://open?vault=Notes&file=Daily%2F2026-10-29", title: "2026-10-29"}`
- **THEN** every device shows a chip reading "2026-10-29" with a note icon and the tooltip "Open in Obsidian: Notes › Daily/2026-10-29.md", and `origin: obsidian` lists the task in a filter

#### Scenario: Obsidian origin on an older client
- **WHEN** a client released before the `obsidian` kind syncs a task carrying an `obsidian` origin, and the user retitles the task there
- **THEN** that client shows the chip with the note's path and no link, and after sync every device still holds the same `obsidian` origin and the new title

#### Scenario: Note origin
- **WHEN** a task carries `{kind: "note", id: "5f0c…", title: "Kitchen plan"}` and that note is on the device
- **THEN** its chip reads "Kitchen plan" with a note icon and opens the note in the app, and `origin: note` lists the task in a filter

#### Scenario: Note origin whose note is gone
- **WHEN** the note a `note` origin names is in the Trash or not on the device
- **THEN** the chip still reads its title, activating it says the note is no longer here and opens nothing, and the origin is kept unchanged

#### Scenario: Form origin
- **WHEN** a request form "Hardware problem" creates a request
- **THEN** the task carries `{kind: "form", id: <form id>, title: "Hardware problem"}` and its chip reads "Hardware problem"

### Requirement: Origin validation
The sync and API write paths SHALL accept an origin only when `kind` is from the closed list, `url` (when present) is an `http` or `https` URL with a host or, for `kind: "url"` alone, an app link (OpenSpec `app-links`: a scheme of the RFC 3986 grammar that is not denied and not `http`, `https` or `mailto`, a colon and a rest without whitespace or control characters, at most 2048 bytes), `provider` (when present) is 1 to 32 lower-case letters, digits or hyphens, and no other member is present. For `kind: "obsidian"` alone, `url` SHALL instead be an Obsidian note link of exactly the form `obsidian://open?vault=<vault>&file=<note>`: scheme `obsidian`, action `open`, no path, fragment or user information, exactly the two query members `vault` (1 to 255 characters) and `file` (1 to 1024 characters) once each, and `id` SHALL equal the decoded `file` (with `.md` appended when it has no extension) or, when the decoded `file` has a `#` with text on both sides, the part before the first `#` (with `.md` appended the same way): Obsidian's `open` action reads `Plan#Next steps` and `Plan#^abc123` as the note `Plan` at a heading or block, while a note whose own name has a `#` keeps the whole `file`; an `obsidian` origin SHALL carry no `provider`. A `note` origin SHALL carry neither a `url` nor a `provider`. Every kind but `url` and `obsidian` SHALL keep the `http(s)` rule, so an `obsidian:` URL on an `issue`, `email` or `import` origin is refused; on a `url` origin it is an app link, which opens only for a viewer whose own list allows it. Anything else SHALL be refused as invalid and change nothing. Go and TypeScript SHALL implement these rules against one shared set of vectors.

#### Scenario: Provider shape
- **WHEN** a client submits `origin: {kind: "issue", provider: "My Tracker", id: "1"}`
- **THEN** the write is rejected as invalid

#### Scenario: Unsafe URL refused
- **WHEN** a client submits `origin: {kind: "url", url: "javascript:alert(1)"}`
- **THEN** the write is rejected as invalid and the task's origin is unchanged

#### Scenario: Unknown kind or member refused
- **WHEN** a client submits `origin: {kind: "ticket", id: "1"}` or `origin: {kind: "url", url: "https://a.example", favicon: "x"}`
- **THEN** the write is rejected as invalid

#### Scenario: Email origin without a URL
- **WHEN** a client submits `origin: {kind: "email", id: "<a1@mail.example>"}`
- **THEN** the write is accepted, and the task shows an origin with no link to open

#### Scenario: Cleared
- **WHEN** a client submits `origin: null`
- **THEN** the origin is removed and the task's other fields are untouched

#### Scenario: Obsidian note link accepted
- **WHEN** a client submits `origin: {kind: "obsidian", id: "Meetings/Kick-off.md", url: "obsidian://open?vault=Work%20notes&file=Meetings%2FKick-off"}`
- **THEN** the write is accepted and every device receives the origin unchanged

#### Scenario: Other Obsidian actions refused
- **WHEN** a client submits an `obsidian` origin whose `url` is `obsidian://new?vault=Notes&name=x`, `obsidian://open?path=%2FUsers%2Fme%2FNotes%2Fa.md`, `obsidian://open?vault=Notes&file=a&content=x` or `obsidian://open?vault=Notes&file=a#h`
- **THEN** each write is rejected as invalid and the task's origin is unchanged

#### Scenario: Label and link disagree
- **WHEN** a client submits `origin: {kind: "obsidian", id: "Daily/2026-10-29.md", url: "obsidian://open?vault=Notes&file=Private%2Fdiary"}`
- **THEN** the write is rejected as invalid

#### Scenario: Obsidian scheme on another kind
- **WHEN** a client submits `origin: {kind: "issue", provider: "github", id: "o/r#1", url: "obsidian://open?vault=Notes&file=a"}`
- **THEN** the write is rejected as invalid

#### Scenario: App link on a url origin
- **WHEN** a client submits `origin: {kind: "url", url: "zotero://select/items/ABC"}`
- **THEN** the write is accepted, every device receives it unchanged, and its chip reads "Zotero"

#### Scenario: Link to a block or heading
- **WHEN** a client submits `origin: {kind: "obsidian", id: "Projects/Plan.md", url: "obsidian://open?vault=Notes&file=Projects%2FPlan%23%5Eabc123"}`
- **THEN** it is accepted, the chip reads "Plan" and opens the note at block `^abc123`, and `origin:` search finds it by `Projects/Plan.md`
- **AND** `file=Inbox%23` or `file=%23Heading` has no anchored reading, so only an `id` equal to the whole file (`Inbox#.md`, `#Heading.md`) is accepted

#### Scenario: Note origin with a link refused
- **WHEN** a client submits `origin: {kind: "note", id: "5f0c", url: "https://a.example"}` or `origin: {kind: "note", id: "5f0c", provider: "x"}`
- **THEN** the write is rejected as invalid

#### Scenario: Note origin accepted
- **WHEN** a client submits `origin: {kind: "note", id: "5f0c", title: "Kitchen plan"}`
- **THEN** the write is accepted and every device receives the origin unchanged

### Requirement: Origin lengths and required members
An origin's `url` SHALL be at most 2048, `id` at most 512 and `title` at most 500 characters; `kind: "url"` SHALL carry a `url`, `kind: "obsidian"` SHALL carry both an `id` and a `url`, and the other kinds SHALL carry an `id`. An encrypted account's ciphertext string SHALL be accepted in place of the object, bounded only by the value limit.

#### Scenario: Kind without its required member
- **WHEN** a client submits `origin: {kind: "url", title: "A page"}` or `origin: {kind: "import", provider: "todoist"}`
- **THEN** the write is rejected as invalid

#### Scenario: Over-long title
- **WHEN** a client submits an origin whose `title` is 600 characters long
- **THEN** the write is rejected as invalid, and the capture screen never produces one because it cuts the shared title to 500 characters first

#### Scenario: Ciphertext accepted
- **WHEN** an encrypted account's device submits `origin: "enc:v1:…"`
- **THEN** the write is accepted and served unchanged

#### Scenario: Obsidian origin without its link
- **WHEN** a client submits `origin: {kind: "obsidian", id: "Daily/2026-10-29.md"}`
- **THEN** the write is rejected as invalid

### Requirement: Origin links open only http(s)
The app SHALL make a task's origin chip a link, and open it from any command, only when the origin's URL as the device reads it, after any decryption, is `http` or `https`, or when the origin's kind is `obsidian` and its URL is a valid Obsidian note link as "Origin validation" defines it. Any other URL SHALL show the chip without a link. The server validates plaintext origins, but cannot check an encrypted one. An Obsidian link SHALL be handed to the system (in a browser through an ordinary link activation, so the browser asks before opening another app; in a native shell through the shell's external-link method, only when the shell lists `obsidian-links`), and the chip's menu SHALL offer "Copy link" for every origin with a URL. This needs no connection and changes nothing that syncs.

#### Scenario: Encrypted origin with an unsafe scheme
- **WHEN** an encrypted account's task origin decrypts on the device to `javascript:alert(1)`
- **THEN** the chip shows without a link and activating it opens nothing

#### Scenario: Ordinary link
- **WHEN** a task's origin is `{kind: "url", url: "https://example.com/page"}`
- **THEN** the chip links to `https://example.com/page` in a new tab without referrer

#### Scenario: Obsidian note opened from the browser
- **WHEN** the user activates the chip of an `obsidian` origin in a desktop browser with Obsidian installed
- **THEN** the browser asks whether to open Obsidian, and Obsidian opens the named note; no new tab is left behind

#### Scenario: Encrypted origin smuggling another Obsidian action
- **WHEN** an encrypted account's origin decrypts on the device to `{kind: "obsidian", id: "a.md", url: "obsidian://new?vault=Notes&name=a"}`
- **THEN** the chip shows without a link and activating it opens nothing

#### Scenario: Shell without Obsidian links
- **WHEN** the web app runs in a native shell whose `capabilities` do not list `obsidian-links` and the user opens an `obsidian` origin's chip menu
- **THEN** the chip has no link and the menu offers "Copy link", which copies the Obsidian link

### Requirement: Who created a task
A task SHALL record in `created_by` the account id of whoever created it, or null when unknown. The write that creates a task SHALL set it in the same batch; server writes on a user's behalf SHALL set it to that user. It SHALL never change after creation: a write that would change a stored value, or give one to a task that exists without it, SHALL be refused, except in the batch that copies a task into another sharing scope, which SHALL keep the original's value. An occurrence record and a split series SHALL carry their series' value, not the writer's. It SHALL be an ordinary, unencrypted task field: written offline, synced, converged by last-writer-wins, exported, and returned by the REST API and the assistant tools.

#### Scenario: Created on a device
- **WHEN** a signed-in user adds a task while offline and the device later syncs
- **THEN** the task has `created_by` set to that user's id on every device and in `GET /api/v1/tasks/{id}`

#### Scenario: Another member edits it
- **WHEN** Ben edits the title of a task Ana created in a shared project
- **THEN** `created_by` is still Ana's id

#### Scenario: A later write is refused
- **WHEN** a device sends a `created_by` op naming another account for an existing task
- **THEN** the server refuses it with reason `created_by_set` and the device gets the stored value back

#### Scenario: Recurring occurrence
- **WHEN** Ben completes a chore with `every day` that Ana created
- **THEN** the occurrence record carries `created_by` Ana and `completed_by` Ben

#### Scenario: Existing tasks
- **WHEN** a task was created before the field existed
- **THEN** its `created_by` is null and no later write can set it, except a copy into another sharing scope, which keeps null

#### Scenario: Concurrent creations converge
- **WHEN** two devices write the same occurrence record offline and both sync
- **THEN** every device shows the same `created_by`

### Requirement: Won't do
An open task SHALL be closable as "Won't do" from the task's menu, the list row menu and the bulk actions, next to Complete. Closing a task without a recurrence rule as won't do SHALL set its completion time and mark it skipped, and SHALL close its open subtasks the same way unless the user keeps open subtasks on completion; closing a recurring task as won't do SHALL skip its current occurrence as Skip does, and a series whose end condition is reached closes as won't do. A won't-do task SHALL leave open views like a completed task, SHALL be listed among completed tasks drawn faint without a strike, with a dash in its circle and "Won't do" in its accessible name, and SHALL not count as done in Done today, statistics, the briefing, the digest or a habit's history. Reopening it SHALL clear both its completion time and the mark. The action SHALL be one local batch with Undo, so it works offline; it uses the existing `completed_at` and `skipped` fields, so concurrent changes converge by last-writer-wins per field, and a task closed as won't do on one device and completed on another ends closed in the state written last. The assistant's `complete_tasks` tool SHALL take `wont_do: true` to do the same.

#### Scenario: Won't do from the row menu
- **WHEN** the user opens the row menu of the open task "Repaint the fence" and picks Won't do
- **THEN** the task leaves the list, a toast "1 task marked Won't do" offers Undo, and in Completed it is faint, not struck through, with a dash in its circle

#### Scenario: Not counted as done
- **WHEN** the user marks one task Won't do and completes another today
- **THEN** Done today and the day's statistics count one task

#### Scenario: Subtasks
- **WHEN** a task with two open subtasks is marked Won't do
- **THEN** all three are closed and marked skipped in one batch, and Undo reopens all three

#### Scenario: Recurring task
- **WHEN** the user marks a task with `every week` due 2026-12-28 Won't do
- **THEN** it stays open, due 2027-01-04, as after Skip

#### Scenario: Reopen
- **WHEN** the user reopens a won't-do task
- **THEN** its completion time and the skipped mark are cleared and it returns to its list

#### Scenario: Two devices
- **WHEN** device A marks a task Won't do and device B completes it, both offline, and both sync
- **THEN** both devices show the task closed, in the state of the later write

#### Scenario: Assistant
- **WHEN** an agent calls `complete_tasks` with `ids: ["t1"]` and `wont_do: true`
- **THEN** t1 is closed with `skipped` true and the result's status for t1 is `wont_do`
