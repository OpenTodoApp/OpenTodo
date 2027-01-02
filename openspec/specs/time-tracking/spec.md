# time-tracking Specification

## Purpose
Tracked time on tasks: time entries as a synced entity next to the estimate, one running entry per user, start and stop from rows, the panel, the keyboard and a running indicator, manual entries, tracked totals on rows and in Today, a CSV export and the API routes behind it.

## Requirements

### Requirement: Time entry entity
A time entry SHALL be an entity of the operation log with `task_id` and `user_id` (fixed at creation), `started_at` (Unix ms), `ended_at` (Unix ms or null while running), `device_id`, an optional `note`, `created_at` and a `deleted_at` tombstone. It SHALL live in the scope of its task, be written offline and queued like any entity, and converge per field by last-writer-wins. Two entries never conflict with each other.

#### Scenario: Two devices track the same task
- **WHEN** device A tracks 20 minutes on a task and device B tracks 30 minutes on the same task, both offline, and both sync
- **THEN** every device holds two entries and the task's tracked total reads 50 minutes

#### Scenario: Invalid values
- **WHEN** a client submits `started_at` as a string, `ended_at` as a negative number, or a `task_id` that is not an id
- **THEN** each operation is rejected as invalid and the entry is unchanged

#### Scenario: Entry on a deleted task
- **WHEN** a task with entries is moved to the Trash
- **THEN** its entries stay stored, are hidden with the task from every list and total, and return with it when it is restored

### Requirement: Time entry authorship
On creation `user_id` SHALL equal the submitting account and SHALL never change; `started_at`, `ended_at`, `note` and `device_id` SHALL be accepted from that account alone; `deleted_at` SHALL be accepted from the author, a project admin and the owner. Viewers of a shared project SHALL NOT create entries. A refused operation SHALL travel back to the author's device with the stored value, so every device converges on it.

#### Scenario: Entry of another member is read-only
- **WHEN** a member of a shared project submits an operation changing another member's entry
- **THEN** the operation is refused with reason `forbidden`, the stored value travels back, and the entry is unchanged on every device

#### Scenario: Viewer cannot track
- **WHEN** a viewer of a shared project submits an entry on one of its tasks
- **THEN** the creation is refused with reason `forbidden` and nothing is stored

### Requirement: One running entry per user
A user SHALL have at most one running entry (`ended_at` null) across all devices. Starting an entry SHALL set the running entry's `ended_at` to the new entry's `started_at` in the same batch. When a device holds two or more running entries of the same user after sync, it SHALL keep the one with the greatest `started_at` (ties by id) and end the others at that start, writing the same values on every device so the repair converges without a prompt.

#### Scenario: Start stops the running one
- **WHEN** an entry on task A has run for 25 minutes and the user starts tracking task B
- **THEN** A's entry ends at B's start with 25 minutes and B's entry is the only running one

#### Scenario: Two devices start while offline
- **WHEN** device A starts task X at 09:00 and device B starts task Y at 09:10, both offline, and both sync at 09:30
- **THEN** every device shows Y running since 09:10 and X's entry closed from 09:00 to 09:10, with no conflict shown

#### Scenario: Stop while offline
- **WHEN** the device is offline and the user stops the running entry
- **THEN** the entry closes at once with the local time, the indicator disappears, and the change is uploaded on the next successful sync

#### Scenario: Stopped on another device
- **WHEN** the running entry is stopped on another device, which syncs
- **THEN** the indicator on this device disappears without a reload and the entry shows the duration the other device wrote

### Requirement: Start and stop from the web app
Every task row's menu and the task panel SHALL offer Start tracking, or Stop tracking while the task's entry runs. In every task list `y` SHALL start tracking the selected task, or stop it when its entry is the running one; with the panel open `y` SHALL act on the open task. A completed or deleted task SHALL offer no start. Completing the task whose entry runs SHALL stop the entry. The actions SHALL work offline and converge as entries do.

#### Scenario: Keyboard start
- **WHEN** a task is selected in Today and the user presses `y`
- **THEN** an entry starts for it, the row's chip reads `0m / 1h` when the task has a one-hour estimate, and the running indicator shows the task's name

#### Scenario: Keyboard stop
- **WHEN** the selected task's entry is the running one and the user presses `y`
- **THEN** the entry ends now and the indicator disappears

#### Scenario: Complete stops tracking
- **WHEN** the user completes the task whose entry has run for 12 minutes
- **THEN** the entry closes with 12 minutes in the same batch as the completion

#### Scenario: Triage keeps its key
- **WHEN** the user presses `y` while processing the Inbox one task at a time
- **THEN** the task is parked in Someday as before and no entry starts

### Requirement: Running indicator
While the user has a running entry the sidebar footer (the bar below 768 px) SHALL show an indicator with the elapsed time (ticking every minute, `h:mm` from one hour) and the task's title, a Stop control, and SHALL open the task on activation. When the entry is the running work stretch of the user's Focus session, activation SHALL open the Focus screen with that session instead, and the footer pill's and the phone bar's accessible names SHALL start with "Go to Focus" followed by their visible text, while the icon rail's control, which opens a menu, SHALL keep its tracking name and offer "Go to Focus" as a menu item; below 768 px the bar's control SHALL then open the Focus screen directly rather than the sheet. The indicator SHALL be a keyboard-operable button with the focus ring at every width. It SHALL be announced once to assistive technology when tracking starts and stops, not on every tick, and SHALL show nothing when no entry runs, except a Focus break, which it shows as focus-mode's "Break in sight" says. It reads the device's entry and Focus session and writes nothing except End the break, as focus-mode's "Break in sight" says, so it behaves the same offline and follows a session started, paused or ended on another device after sync.

#### Scenario: Indicator on a desktop
- **WHEN** an entry on "Write the report" has run for 1 hour and 5 minutes on a 1280 px screen
- **THEN** the sidebar footer reads "1:05 · Write the report" with a Stop control, and Enter on it opens the task panel

#### Scenario: Indicator on a phone
- **WHEN** the same entry runs on a 390 px screen
- **THEN** the bar shows the elapsed time as a control that opens a sheet with the task's title, Open and Stop

#### Scenario: Back to a running Focus session
- **WHEN** a Focus session on "Write the report" has run 5 minutes and the user is on Today at 1280 px
- **THEN** the footer reads "5m · Write the report" as before, its name is "Go to Focus: 5m · Write the report", and Enter on it opens the Focus screen with the running session, while Stop still ends the entry without leaving Today

#### Scenario: Back to Focus on a phone
- **WHEN** the same session runs on a 390 px screen and the user taps the bar's time
- **THEN** the Focus screen opens with the running session and no sheet is shown

#### Scenario: Nothing running
- **WHEN** no entry is running
- **THEN** the footer and the bar show no tracking control

### Requirement: Time tab and manual entries
The task SHALL have Time entries (`web-app` "Version history and Time entries from the task") listing the task's entries, newest first, each with its day, start and end times, duration, note and, in a shared project, who tracked it; a total; when any subtask at any depth (completed ones included, deleted ones not) has entries, a line "With subtasks" with the task's total plus theirs, which changes no other total, statistic or filter; and Start or Stop. The user SHALL add an entry by duration (`45m`, `1h30`, `90`) ending now or on a chosen day, or by start and end; edit the start, end and note of their own entries; and delete them. An end before the start SHALL be refused in the form. Entries SHALL be written offline and converge per field.

#### Scenario: Log past work
- **WHEN** the user opens Time entries, enters `1h30` and saves
- **THEN** one closed entry of 90 minutes ending now appears at the top and the total grows by 1 h 30 m

#### Scenario: Edit an end time offline
- **WHEN** the device is offline and the user changes an entry's end from 10:30 to 10:45
- **THEN** the entry reads 15 minutes longer at once and the change syncs later; a concurrent note edit on another device keeps both changes, because they are separate fields

#### Scenario: End before start
- **WHEN** the user enters an end time earlier than the start
- **THEN** the form shows the error, saves nothing, and the entry is unchanged

#### Scenario: Who tracked what
- **WHEN** two members tracked a task of a shared project
- **THEN** each entry names its author and the total sums both; only the author's entries carry Edit and Delete

#### Scenario: Time of the subtasks
- **WHEN** "Prepare monthly report" has 30 minutes of its own and its subtasks have 45, 20 (a subtask of a subtask) and 10 minutes (completed)
- **THEN** its Time entries show "Total 30m" and under it "With subtasks 1h 45m", and Statistics still count each entry once

### Requirement: Tracked time on rows and in Today
When a task has entries its row SHALL show the tracked total in the estimate chip as `tracked / estimate` (`35m / 1h`), or `35m tracked` without an estimate; a running entry SHALL count to the current minute. Today's page header SHALL show the day's tracked total (the user's entries that started on the local day, running ones to now) beside the planned total (the estimates of the open tasks listed), both computed on the device and both live; a total that is zero SHALL be left out, and with both zero the header shows neither. The tracked total SHALL be a link that opens Statistics on Today (statistics "Opening Statistics on a period"), on every screen size, the phone screens included; the planned total SHALL stay plain text. The link SHALL be told apart from the text around it by more than colour, SHALL be reachable by keyboard in the header's reading order, and SHALL have a touch target of at least 44 px tall on a touch screen that takes its own room in the line and overlaps nothing around it. Nothing SHALL be stored or sent for these figures or for the link, which works offline like Statistics.

#### Scenario: Chip with tracked and estimate
- **WHEN** a task estimated at one hour has entries totalling 35 minutes
- **THEN** its row chip reads `35m / 1h` and its accessible name reads "35 minutes tracked of 1 hour estimated"

#### Scenario: Today totals
- **WHEN** Today lists open tasks estimated at 3 hours and the user tracked 1 hour 20 minutes since midnight
- **THEN** the header reads "3h planned · 1h 20m tracked" and the tracked figure grows as the running entry ticks

#### Scenario: Offline totals
- **WHEN** the device is offline
- **THEN** rows and Today show the same totals from local data with no request

#### Scenario: Nothing tracked yet
- **WHEN** Today lists open tasks estimated at 3 hours and the user has tracked nothing today
- **THEN** the header reads "3h planned", without "0m tracked" and without a link

#### Scenario: From Today to today's entries
- **WHEN** the header reads "3h planned · 1h 20m tracked" and the user activates "1h 20m tracked"
- **THEN** Statistics opens on Today with today's entries listed under the tiles, and going back returns to Today

#### Scenario: By keyboard
- **WHEN** the user tabs into Today's header and presses Enter on the tracked total
- **THEN** Statistics opens on Today and focus is on its heading, so the next Tab reaches the period chooser

#### Scenario: On a phone
- **WHEN** Today is open on a 390 px touch screen and the user taps "1h 20m tracked" in the lead line under the title
- **THEN** Statistics opens on Today in the phone screens, and the system's back gesture returns to Today where it was

#### Scenario: Offline link
- **WHEN** the device is offline and the user activates the tracked total
- **THEN** Statistics opens on Today from local data with no request

#### Scenario: Time tracking switched off
- **WHEN** the current workspace has Time tracking switched off
- **THEN** Today's header shows no tracked total and no link, as before

### Requirement: Encrypted accounts
For an account with end-to-end encryption the `note` of a time entry SHALL be encrypted on the device like a comment body, while `task_id`, `user_id`, `started_at`, `ended_at`, `device_id`, `created_at` and `deleted_at` SHALL stay plaintext. Server features that show notes (CSV export, the MCP tool) SHALL show a ciphertext note as "[encrypted]" and SHALL never fail because of it.

#### Scenario: Encrypted note
- **WHEN** an encrypted account logs 30 minutes with the note "call with the client"
- **THEN** the `note` operation carries ciphertext, `started_at` and `ended_at` are plaintext, and the server's CSV shows the minutes with "[encrypted]" in the note column

### Requirement: Time entry read routes
`GET /api/v1/time-entries` SHALL list the live entries the caller can read, newest first, with the filters `task`, `from`, `to` (local days in the `tz` parameter's zone, else UTC), `running=true` and `format=csv`; `GET /api/v1/tasks/{id}/time-entries` SHALL list one task's. Both require authentication and are allowed to every token scope. A task the caller cannot read SHALL answer 404.

#### Scenario: List a task's entries
- **WHEN** a client requests `GET /api/v1/tasks/{id}/time-entries` for a task with three entries, one deleted
- **THEN** the response lists the two live entries, newest first, each with `id`, `taskId`, `userId`, `startedAt`, `endedAt`, `minutes`, `note` and `deviceId`

#### Scenario: Anonymous request
- **WHEN** a request without credentials asks for `/api/v1/time-entries`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Foreign task
- **WHEN** a client lists the entries of a task id the caller cannot read, or that does not exist
- **THEN** the response is 404 `not_found`

#### Scenario: Bad range
- **WHEN** a client requests `from=2026-13-01`
- **THEN** the response is 400 `invalid_input` naming `from`

### Requirement: Time entry write routes
`POST /api/v1/time-entries` SHALL start an entry (`taskId` alone) or log a closed one (`startedAt` and `endedAt`, optional `note`), `POST /api/v1/time-entries/stop` SHALL stop the caller's running entry, `PATCH /api/v1/time-entries/{id}` SHALL change `startedAt`, `endedAt` and `note`, and `DELETE /api/v1/time-entries/{id}` SHALL tombstone one. All require authentication, write through the operation log, wake the caller's devices, and refuse read tokens. An `agent` token SHALL reach the first three through the agent tool registry (`start_timer`, `log_time`, `stop_timer`, `update_time_entries`) under the assistant switches, limits and audit of `account-access` "Agent content routes": its start SHALL be refused with 409 `timer_running` while another entry of the user runs unless the body carries `stopRunning: true`, its PATCH SHALL be limited to entries the same token created (403 `not_permitted` otherwise), and its `DELETE` SHALL be refused with 403 `insufficient_scope`.

#### Scenario: Start from the API
- **WHEN** a full token POSTs `{"taskId":"<id>"}` to `/api/v1/time-entries` while another entry runs
- **THEN** the response is 201 with the new running entry, the previous entry is closed at the new start in the same batch, and the user's devices show both after their next sync

#### Scenario: Log a closed entry
- **WHEN** a client POSTs `{"taskId":"<id>","startedAt":1760950800000,"endedAt":1760954400000,"note":"review"}`
- **THEN** the response is 201 with a one-hour entry

#### Scenario: Anonymous write
- **WHEN** a request without credentials POSTs to `/api/v1/time-entries`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Read token on a write
- **WHEN** a `read` token POSTs to `/api/v1/time-entries/stop`
- **THEN** the response is 403 `insufficient_scope` and no entry changes

#### Scenario: End before start
- **WHEN** a client POSTs an entry whose `endedAt` is smaller than `startedAt`, or PATCHes one into that state
- **THEN** the response is 400 `invalid_input` naming the fields and nothing is written

#### Scenario: Unknown or foreign task
- **WHEN** a client starts an entry on a task id that does not exist or that the caller cannot read
- **THEN** the response is 404 `not_found` and nothing is written

#### Scenario: Nothing to stop
- **WHEN** a client POSTs to `/api/v1/time-entries/stop` while no entry of the caller runs
- **THEN** the response is 404 `not_found` with a message saying no entry is running

#### Scenario: Another member's entry
- **WHEN** a member PATCHes or DELETEs an entry another member created
- **THEN** the response is 403 `forbidden` and the entry is unchanged

#### Scenario: Agent logs time
- **WHEN** both assistant switches are on and an `agent` token POSTs a closed 25 minute entry
- **THEN** the response is 201, the entry carries device `agent:<token-id>`, an `agent.write` event for `log_time` is recorded, and history shows "AI assistant (<token name>)"

#### Scenario: Agent start while the person's timer runs
- **WHEN** an `agent` token POSTs `{"taskId":"<id>"}` while the person's entry runs
- **THEN** the response is 409 `timer_running` and the person's entry keeps running

#### Scenario: Agent with writes switched off
- **WHEN** the owner's switch for assistant writes is off and an `agent` token POSTs to `/api/v1/time-entries/stop`
- **THEN** the response is 403 `writes_disabled_by_owner` and no entry changes

#### Scenario: Agent deletes an entry
- **WHEN** an `agent` token sends `DELETE /api/v1/time-entries/{id}` for an entry it created
- **THEN** the response is 403 `insufficient_scope` and the entry stays

### Requirement: CSV export of entries
The CSV (`format=csv` on the list route, the Statistics action and `ot time export`) SHALL have a header row and the columns `date`, `start`, `end`, `minutes`, `task`, `project`, `labels`, `note`, then one column per custom field of the task's project; one row per live entry of a live task, UTF-8, times in the caller's zone. A running entry SHALL have an empty `end` and minutes up to the export time.

#### Scenario: Export a week
- **WHEN** the user exports entries from 2026-10-12 to 2026-10-18 with two entries on a task in "Client A" carrying the custom field "Rate"
- **THEN** the file has a header, two rows with the task's title, "Client A", its labels joined by `;` and a "Rate" column, and opens in a spreadsheet without re-encoding

#### Scenario: Export from the device
- **WHEN** the user chooses Export time entries in Statistics while offline
- **THEN** the file is produced from local data with the same columns as the server's CSV

### Requirement: Focus details on a time entry
A time entry SHALL have three additive, plaintext fields: `focus_mode` (a string, default `""`), `focus_session` (an integer 0 to 99, default `0`) and `planned_end_at` (a Unix millisecond instant not before `started_at`, or null, the default). They SHALL be accepted from the entry's author alone, converge per field by last-writer-wins, travel in the JSON export and the entry representations (as `focus: {mode, session, plannedEndAt}`, or `null` while `focus_mode` is empty), and SHALL NOT appear in the CSV export. A value outside these bounds SHALL be refused as an invalid operation. A reader SHALL keep and show an unknown `focus_mode` value rather than refuse it.

#### Scenario: Older entry
- **WHEN** a client reads an entry written before this change
- **THEN** its `focus` is `null` and nothing else about it changes

#### Scenario: Invalid planned end
- **WHEN** a client submits `planned_end_at` earlier than the entry's `started_at`, or `focus_session` of 120
- **THEN** the operation is rejected as invalid and the entry is unchanged

#### Scenario: Another member edits the details
- **WHEN** a member of a shared project submits `planned_end_at` on another member's entry
- **THEN** the operation is refused with reason `forbidden` and the stored value travels back

#### Scenario: Concurrent extend and stop
- **WHEN** the laptop writes a later `planned_end_at` on the running entry while the phone, offline, stops it, and both sync
- **THEN** every device shows the entry stopped at the phone's time with the laptop's `planned_end_at`, the same on every device

### Requirement: Running entry route
`GET /api/v1/time-entries/running` SHALL answer 200 `{entry, serverTime}` where `entry` is the caller's own running entry in the list routes' shape plus `taskTitle` and `focus`, or `null` when none runs. It SHALL require authentication, SHALL be allowed to every token scope, and SHALL never return another member's entry. For an end-to-end encrypted account `taskTitle` SHALL be the stored ciphertext.

#### Scenario: A panel reads the session
- **WHEN** a `read` token requests the route while the user's third Pomodoro runs since 10:00 on "Write the report"
- **THEN** the response is 200 with the entry, `taskTitle` "Write the report", `focus: {"mode":"pomodoro","session":3,"plannedEndAt":<10:25>}` and `serverTime`

#### Scenario: Nothing running
- **WHEN** the user is on a break or no entry runs
- **THEN** the response is 200 `{"entry": null, "serverTime": …}`

#### Scenario: Another member's running entry
- **WHEN** a member of a shared project has a running entry on a shared task and the caller requests the route
- **THEN** that entry is not returned

#### Scenario: Anonymous request
- **WHEN** a request without credentials asks for `/api/v1/time-entries/running`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Wrong method
- **WHEN** a client sends `POST /api/v1/time-entries/running`
- **THEN** the response is 405 with the JSON error envelope and nothing is written

### Requirement: Tracked time of a repeating task
For a repeating task the tracked total shown in the app against its estimate SHALL count only the live entries that started since its current occurrence began: the latest completion or skip among the series' live occurrence records dated before its current due date, none counting before the first. An entry SHALL count whole for the occurrence it started in. This total SHALL be the one of the row chip, the task's Time entries and the How line's tracked part, the filter terms `tracked occurrence` and `tracked occurrence cmp duration`, and the agent tools' `tracked_minutes_occurrence`, the device and the server computing it identically, pinned by shared test vectors. Time entries SHALL keep listing every entry of the task and, when earlier occurrences have entries, show "All occurrences" with the sum of every entry under the total. What 1.0 clients and stored programs read SHALL keep counting every entry of the task, as in v1.0.0: the agent tools' `tracked_minutes`, the automation condition `tracked`, the filter terms `tracked` and `tracked cmp duration` (saved views, sidebar counts, routine Find tasks steps), and also statistics, the CSV export, Today's tracked total, the routine step Tracked time and `list_time_entries`. `tracked_minutes_occurrence` SHALL be present on a repeating task only. Nothing SHALL be stored, moved or rewritten: both figures are computed from the entries and the occurrence records each device holds, work offline and follow synced completions, skips and undos.

#### Scenario: The next occurrence starts at zero
- **WHEN** a daily task estimated at 30 minutes has 40 minutes tracked, is completed, and 10 minutes are tracked on its next occurrence
- **THEN** its row chip reads `10m / 30m`, Time entries reads "Total 10m" with "All occurrences 50m" under it and lists both entries, and `get_task` returns `tracked_minutes` 50 and `tracked_minutes_occurrence` 10

#### Scenario: 1.0 readers keep the total
- **WHEN** a repeating task has 30 minutes tracked before a completion and 10 after
- **THEN** `tracked_minutes` is 40, a routine condition `tracked: {min_minutes: 30}` matches it, a saved view `tracked >= 30m` lists it, and `tracked occurrence >= 30m` does not

#### Scenario: A task that does not repeat
- **WHEN** a task without a rule has 30 minutes tracked
- **THEN** `get_task` returns `tracked_minutes` 30 and no `tracked_minutes_occurrence`

#### Scenario: A habit's skip starts a new occurrence
- **WHEN** a habit with 20 minutes tracked is skipped and nothing is tracked on the next occurrence
- **THEN** its row shows no tracked time and `tracked occurrence` does not match it, while `tracked` still does

#### Scenario: Undo of a completion
- **WHEN** the user completes a repeating task with 40 minutes tracked and chooses Undo
- **THEN** the trashed occurrence record no longer counts and the row reads `40m / 30m` again

#### Scenario: A plain skip writes no record
- **WHEN** a repeating task that is not a habit is skipped
- **THEN** no occurrence starts there and its tracked time stays with the next occurrence

#### Scenario: Reports keep every entry
- **WHEN** the user exports the week's entries of a repeating task completed twice that week
- **THEN** the CSV lists every entry of both occurrences, and Statistics counts them on their days

### Requirement: Tracked time over the estimate
When a task's tracked total (the one its row chip shows, the current occurrence's for a repeating task) is greater than its estimate, the tracked figure SHALL take the danger tone: in the row chip only the tracked figure of `tracked / estimate`, and on the task panel's How line the tracked part. The clock icon, the slash and the estimate SHALL keep their usual tone, and a total equal to the estimate, or a task without an estimate, SHALL show no warning. In a list where a row shows tracked time, the estimate column SHALL be wide enough for the whole pair (`1h 20m / 2h`), on every row of the list so the columns stay aligned. While Time tracking is on and the task has entries, the task page's Estimate row SHALL read `tracked / estimate` with the same tone and SHALL still open the estimate editor; without entries it SHALL read the estimate alone. The figures and the tone SHALL follow a running entry, a new, edited or deleted entry and a new estimate without a reload. Nothing SHALL be stored or sent: they are computed on the device from the entries it holds, work offline and follow synced entries and estimates.

#### Scenario: Over the estimate in the list
- **WHEN** a task estimated at 5 minutes has entries of 10 and 12 minutes
- **THEN** its row chip reads `22m / 5m` with only `22m` in the danger tone

#### Scenario: At the estimate
- **WHEN** the estimate of that task becomes 22 minutes
- **THEN** its row chip reads `22m / 22m` in the usual tone, and the panel's "22m tracked" part is in the usual tone

#### Scenario: The task page
- **WHEN** the user opens that task, estimated at 5 minutes, on its page
- **THEN** the Estimate row reads `22m / 5m` with only `22m` in the danger tone, and activating it opens the estimate editor

#### Scenario: Nothing tracked
- **WHEN** a task estimated at 5 minutes has no entries
- **THEN** its row chip and the page's Estimate row read `5m`

### Requirement: Time with subtasks
A task whose subtasks have tracked time SHALL show its time together with theirs, marked "with subtasks", in its row and in its details. A task without subtasks' time SHALL show its own time as before.

#### Scenario: A parent with tracked subtasks
- **WHEN** a task has 1 hour tracked and its subtask 30 minutes
- **THEN** the task's row shows "1h 30m with subtasks"
