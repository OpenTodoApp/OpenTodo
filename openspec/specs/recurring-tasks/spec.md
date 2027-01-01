# recurring-tasks Specification

## Purpose
Defines recurring tasks: the human-readable rule stored on a task, how the next occurrence is computed for calendar and completion-relative rules, end conditions, skipping, editing a series versus one occurrence, and how completions converge when several devices act on the same occurrence offline.

## Requirements

### Requirement: Recurrence rule field
A task SHALL have an optional `recurrence` rule stored as a human-readable string, and an optional `series_id` that links a completed or detached occurrence to its series. Both fields SHALL be additive, settable offline, synced as ordinary field operations and SHALL converge by last-writer-wins. A rule SHALL be accepted only if it parses under the shared grammar; a task with a rule SHALL also have a due date.

#### Scenario: Set a rule offline
- **WHEN** the device is offline and the user sets `every weekday` on a task due tomorrow
- **THEN** the task shows the repeat indicator at once and the rule is uploaded on the next successful sync

#### Scenario: Invalid rule rejected
- **WHEN** a client submits `every blursday` or a rule longer than 200 characters
- **THEN** the write is rejected as an invalid operation and the task keeps its previous rule

#### Scenario: Concurrent rule edits
- **WHEN** device A sets `every day` and device B sets `every week` on the same task offline, and both sync
- **THEN** every device shows the rule with the greater timestamp and computes the same next occurrence from it

### Requirement: Rule grammar
The grammar SHALL be case-insensitive English of the form `every <pattern> [after completion] [until YYYY-MM-DD | for N times]` and SHALL be documented. Patterns SHALL include `day`, `N days`, `week`, `N weeks`, `N weeks on` one or more weekday names (`every 2 weeks on saturday`), `weekday`, `month`, `N months`, `year`, one or more weekday names, a day of month (`15th`) or several (`1st, 15th`, `10th and 25th`: each of those days every month, separated like weekday names, stored in ascending order without repeats, each clamped to the month's last day like a single day, a date two of them fall on counting once), `last day`, an ordinal weekday of the month (`1st weekday` to `4th weekday`, or `last weekday`: that Monday-to-Friday day of each month, counting only Monday to Friday), an ordinal weekday (`2nd tuesday`, `last friday`), and an ordinal weekday of a month (`last sunday of march`, `4th thursday in november`: that weekday once a year in that month, `of` or `in`, full month names or their first three letters, stored with `of` and the full name). Ordinals SHALL be written as words (`first` to `fourth`, `last`) or with a suffix (`1st` to `4th`). Parsing SHALL produce one canonical lowercase form that is what gets stored, with ordinals in suffix form (`every first weekday` is stored as `every 1st weekday`, `every week on tue` as `every tuesday`). `N weeks on` weekdays SHALL be a calendar pattern, never completion-relative. A rule is a string field, so it works offline and converges by the field's last-writer-wins like any other.

#### Scenario: Canonical storage
- **WHEN** the user types `Every  2nd  Tuesday`
- **THEN** the stored rule is `every 2nd tuesday` and the preview shows the next three second Tuesdays

#### Scenario: Weekday list
- **WHEN** the user enters `every mon, wed, fri`
- **THEN** the rule is accepted and the next occurrence is the first of those weekdays after the current due date

#### Scenario: Week interval on a weekday
- **WHEN** the user enters `every 2 weeks on sat`, `every 3 weeks on mon and thu` or `every week on tuesday`
- **THEN** the stored rules are `every 2 weeks on saturday`, `every 3 weeks on monday, thursday` and `every tuesday`, while `every 2 weeks on saturday after completion` and `every 2 months on monday` are rejected

#### Scenario: First and second weekday of the month
- **WHEN** a task with `every first weekday` is due 2026-02-02 and is completed, and a task with `every 2nd weekday` is due 2026-02-03 and is completed
- **THEN** the first is stored as `every 1st weekday` and becomes due Monday 2026-03-02, and the second becomes due Tuesday 2026-03-03, because 1 March 2026 is a Sunday and weekends are not counted

#### Scenario: Ordinal weekday of the month is a calendar pattern
- **WHEN** the user enters `every first weekday after completion` or `every 5th weekday`
- **THEN** the rule is rejected, while `every 4th weekday for 6 times` and `every first weekday until 2027-03-31` are accepted

#### Scenario: Same result on server and client
- **WHEN** the same rule and due date are evaluated by the server and by a client
- **THEN** both produce the same next occurrence date for every rule in the shared test vectors

#### Scenario: A weekday of one month every year
- **WHEN** a task due on 28 March 2027 has the rule `every last Sunday in March` and is completed on time
- **THEN** the stored rule is `every last sunday of march` and the next due date is 26 March 2028, the last Sunday of March that year

#### Scenario: Shared with calendars and imports
- **WHEN** a CalDAV client sends `FREQ=YEARLY;BYMONTH=11;BYDAY=4TH`, or a Todoist export has `every 4th Thursday of November`
- **THEN** the task's rule is `every 4th thursday of november`, and the same rule is served back as that RRULE

#### Scenario: Several days of the month
- **WHEN** the user enters `every 10th and 1st` on a task due 2026-10-01 and completes it on time twice
- **THEN** the stored rule is `every 1st, 10th`, and the task becomes due 2026-10-10 and then 2026-11-01

#### Scenario: Several days in a short month
- **WHEN** a task with `every 15th, 31st` is due 2027-02-15 and is completed on time
- **THEN** it becomes due 2027-02-28, and after that 2027-03-15

#### Scenario: Not a list of days
- **WHEN** the user enters `every 1st, 3rd tuesday`, `every 1st, last day` or `every 1st, 10th after completion`
- **THEN** the rule is rejected

#### Scenario: Several days with calendars
- **WHEN** a CalDAV client sends `FREQ=MONTHLY;BYMONTHDAY=1,15`
- **THEN** the task's rule is `every 1st, 15th`, and it is served back as that RRULE, while `FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=1,15` and `BYMONTHDAY=1,-1` stay as client data

### Requirement: Next occurrence for calendar rules
For a rule without `after completion`, the next occurrence SHALL be the first date matching the pattern strictly after the current due date that is not an exception date of the series (see "Exceptions come from the records"). If that date is already in the past, the next occurrence SHALL instead be the first matching date after today that is not an exception date, so overdue recurring tasks catch up rather than pile up. Day-of-month patterns that do not exist in a month SHALL use that month's last day. For `every N weeks on` weekdays, a matching date SHALL be one of the weekdays in a week (Monday to Sunday) that is a multiple of N weeks from the week of the current due date, also while catching up, the same dates as an iCalendar `FREQ=WEEKLY;INTERVAL=N;BYDAY` rule with the due date as its start; a due date on another weekday SHALL count as an occurrence of its own. A task without a due date that gets such a rule SHALL be due on the nearest of its weekdays from today on. The due time, if any, SHALL be preserved. Every device and the server SHALL compute the same dates offline from the rule and the due date.

#### Scenario: Every last weekday of the month
- **WHEN** a task with `every last weekday` due Friday 2026-10-30 is completed
- **THEN** its due date becomes Monday 2026-11-30

#### Scenario: Catch up after being overdue
- **WHEN** a task with `every day` due five days ago is completed today
- **THEN** its due date becomes tomorrow, with no occurrences generated for the missed days

#### Scenario: Short month
- **WHEN** a task with `every month` due 2027-01-31 is completed
- **THEN** its due date becomes 2027-02-28

#### Scenario: Jump over an exception
- **WHEN** a task with `every day` due the 12th has a skipped record for the 13th and is completed
- **THEN** its due date becomes the 14th

#### Scenario: Every other Saturday from a Wednesday
- **WHEN** a task with `every 2 weeks on saturday` due Wednesday 2026-11-04 is completed, and then completed again
- **THEN** its due date becomes Saturday 2026-11-07, then Saturday 2026-11-21

#### Scenario: Week interval keeps its phase while catching up
- **WHEN** a task with `every 2 weeks on saturday` due 2026-11-07 is completed on Sunday 2026-12-06
- **THEN** its due date becomes Saturday 2026-12-19, not 2026-12-12

### Requirement: Completion-relative rules
For a rule with `after completion`, the next occurrence SHALL be computed from the local calendar date on which the task was completed, not from the previous due date, and the due time SHALL be preserved. That date SHALL stand even when a record already holds it, so completing the task again on the same day SHALL give the same due date each time; the exception jump of "Exceptions come from the records" applies to calendar rules. Every device and the server SHALL compute the same date offline from the rule and the completion day, so concurrent completions converge.

#### Scenario: Every 3 days after completion
- **WHEN** a task with `every 3 days after completion` due Monday is completed on Wednesday
- **THEN** its due date becomes Saturday

#### Scenario: Completed early
- **WHEN** the same task is completed on the Sunday before its Monday due date
- **THEN** its due date becomes the following Wednesday

#### Scenario: Completed again the same day
- **WHEN** a task with `every 3 days after completion` due Monday is completed on Monday, and then completed again several times that same Monday
- **THEN** its due date is Thursday after every completion, never a later date

### Requirement: End conditions
A rule MAY end on a date (`until YYYY-MM-DD`) or after a number of completed occurrences (`for N times`). When the computed next occurrence is after the end date, or the number of completed occurrences of the series has reached N, completing the task SHALL complete it like a non-recurring task. Skipped occurrences SHALL not count towards N. The count SHALL be derived from the completed occurrence records so that it converges without a separate counter. An open occurrence record SHALL use up one of the remaining occurrences while it is open, so the current occurrence and the projections never exceed `N` minus the done and open records; completing an open record leaves that total unchanged. Every occurrence, records included, SHALL be on or before the `until` date.

#### Scenario: Last occurrence
- **WHEN** a task with `every day until 2026-10-12` due 2026-10-12 is completed
- **THEN** the task gains a completion time and moves to Completed, and no further occurrence is scheduled

#### Scenario: Count reached on two devices
- **WHEN** two devices offline each complete the ninth occurrence of a `for 10 times` series, then sync
- **THEN** both show one ninth completion and the same tenth occurrence due, and the series ends after that tenth completion

#### Scenario: Open record uses up an occurrence
- **WHEN** a series with `every day for 5 times` has two done records, is due today, and tomorrow's occurrence was moved to the evening as an open record
- **THEN** the projections show one more day after tomorrow, and none after it

### Requirement: Skip an occurrence
The user SHALL be able to skip the current occurrence from the detail panel and the keyboard. Skipping SHALL move the task to the next occurrence and SHALL be an ordinary due-date change, so it works offline and converges by last-writer-wins. For a task that is not a habit, skipping SHALL create no occurrence record.

#### Scenario: Skip this week
- **WHEN** the user skips a task with `every monday` due 2026-10-12
- **THEN** its due date becomes 2026-10-19 and nothing is added to Completed

#### Scenario: Skip on two devices
- **WHEN** two devices skip the same occurrence offline and sync
- **THEN** every device shows the task due on the same next occurrence, not two steps ahead

### Requirement: Skipping a habit
For a habit (OpenSpec `habits`), skipping SHALL also write the occurrence record of the skipped date marked `skipped`, with the derived record id, so concurrent skips converge to one record. Such a record SHALL not count towards `for N times`, whether the count is taken on a device or by the server.

#### Scenario: Skip a habit
- **WHEN** the user skips a habit with `every monday` due 2026-10-12
- **THEN** its due date becomes 2026-10-19, nothing is added to Completed, and the 12th shows as skipped in the habit's history

#### Scenario: Skipped habit record does not count
- **WHEN** a habit with `every day for 2 times` is skipped on the first day and completed on the next two
- **THEN** the series ends with the second completion, on every device and when the completion comes through the API

### Requirement: Series edits and detached occurrences
Edits to a recurring task's title, description, project, priority, labels, due time or rule SHALL apply to the series, because the series is the task. The detail panel SHALL offer "This occurrence only", which SHALL write the current occurrence's record (open, no rule, `series_id` and `occurrence_date` set) and move the series to its next free occurrence. The record's id SHALL be derived from the series id and the occurrence date so concurrent detaching converges. When the series' title, priority, labels, project, section, estimate, due time and zone, assignee or location changes, the same batch SHALL write the new value to every open record of the series whose value of that field still equals the series' previous value; done and skipped records, notes and record dates SHALL NOT change, except as "Also past ones" (requirement "All occurrences including past ones") writes them when the user chose it. Copies made before records carried `occurrence_date` SHALL stay standalone tasks.

#### Scenario: Rename the series
- **WHEN** the user renames a recurring task
- **THEN** the next occurrence carries the new title after completion, with no prompt

#### Scenario: Detach and move one occurrence
- **WHEN** the user chooses "This occurrence only" on a task with `every monday` due 2026-10-12 and moves the copy to Tuesday
- **THEN** an open record of 2026-10-12 without a rule is due 2026-10-13, and the series is due 2026-10-19 with its rule intact

#### Scenario: Detached on two devices offline
- **WHEN** two devices detach the same occurrence offline and sync
- **THEN** exactly one record of that occurrence exists on every device

#### Scenario: Rename carries to a moved session
- **WHEN** Wednesday's "Study" occurrence was moved to 19:00, Thursday's was renamed "Study: mock exam", and the user renames the series "Spanish"
- **THEN** Wednesday's occurrence is titled "Spanish" at 19:00, Thursday's keeps "Study: mock exam", and the series is "Spanish"

#### Scenario: Only future ones by default
- **WHEN** the user renames a series that has done records without changing the second choice
- **THEN** the series and its open records are renamed and every done record keeps its title

### Requirement: Convergent completion across devices
Completing an occurrence SHALL produce a completed occurrence record whose id is derived from the series id and the occurrence date, carrying the task's fields, the completion time and `series_id`, and SHALL set the series due date to the computed next occurrence. Because both the record id and the next due are functions of the same inputs, devices that complete the same occurrence without seeing each other SHALL converge to one record and one next occurrence.

#### Scenario: Same occurrence completed on two offline devices
- **WHEN** devices A and B both complete the `every day` task due 2026-10-12 while offline, then sync
- **THEN** Completed lists that occurrence once on every device and the task is due 2026-10-13 everywhere

#### Scenario: Completion-relative on different days
- **WHEN** device A completes an `every 3 days after completion` occurrence on Monday and device B completes the same occurrence on Tuesday, both offline, then sync
- **THEN** every device holds one completion record and the series due date from the device whose completion was stamped later

#### Scenario: Deleted series
- **WHEN** a series is deleted on one device while another completes its current occurrence offline
- **THEN** after sync the series stays deleted and the completed occurrence record remains in Completed

### Requirement: Recurring tasks in views
Today, Upcoming and project views SHALL show a recurring task once, at its current occurrence, with a repeat indicator and the rule visible in the detail panel. Completed SHALL list each completed occurrence as its own entry. The detail panel SHALL show a preview of the next three occurrences, computed locally, and SHALL make the rule, skip and detach controls reachable with the keyboard. The calendar's Plan mode (OpenSpec `planner-view`) SHALL additionally draw the occurrences that would follow the current one, dimmed and read-only, computed on the device from the rule and never written. Day, Week and Month SHALL draw them too while the device's "Show repeating occurrences" switch is on (see "Projected occurrences in the calendar"), and Upcoming SHALL list them only when its own switch is on (see "Repeating occurrences in Upcoming"); every other view shows only the current occurrence.

#### Scenario: One row per series
- **WHEN** Upcoming is opened with a task due tomorrow that repeats daily, and Upcoming's "Show repeating occurrences" is off
- **THEN** the task appears under Tomorrow only, with the repeat indicator

#### Scenario: Preview updates offline
- **WHEN** the device is offline and the user changes the rule in the detail panel
- **THEN** the next-three preview updates immediately

#### Scenario: Projected in the plan only
- **WHEN** the calendar's "Show repeating occurrences" is off on the device and a task with `every monday` due next Monday is viewed in Upcoming, the Month and the Plan
- **THEN** Upcoming and the Month list it on next Monday only, and the Plan lists it on next Monday as a row and on the Mondays after as dimmed projections that cannot be moved and write nothing

### Requirement: Deadline follows the series
When a series moves to its next occurrence (by completion, skip or detaching), a deadline on the series SHALL move by the same number of calendar days as the due date moved. The completed occurrence record and a detached copy SHALL keep the deadline of the occurrence they were made from. The shift SHALL be a function of the old and new due dates computed on the device, so devices that complete the same occurrence offline converge on the same deadline.

#### Scenario: Weekly report
- **WHEN** a task with `every monday` due 2026-10-12 and the deadline 2026-10-14 is completed
- **THEN** the series is due 2026-10-19 with the deadline 2026-10-21, and the completed record keeps the deadline 2026-10-14

#### Scenario: Catch-up keeps the distance
- **WHEN** a task with `every day` due 2026-10-09 and the deadline 2026-10-10 is completed on 2026-10-14
- **THEN** the series is due 2026-10-15 with the deadline 2026-10-16

#### Scenario: Two devices complete offline
- **WHEN** two devices complete the same occurrence of a series with a deadline while offline, then sync
- **THEN** every device shows one completed record and the same next due date and deadline

#### Scenario: Series without a deadline
- **WHEN** a series without a deadline is completed
- **THEN** no deadline operation is written and the series still has none

### Requirement: Start date and evening on a series
When a series moves to its next occurrence (by completion, skip or detaching), a start date on the series SHALL move by the same number of calendar days as the due date moved, and the evening flag SHALL stay on the series. The completed occurrence record and a detached copy SHALL keep the start and evening values of the occurrence they were made from. The shift SHALL be a function of the old and new due dates computed on the device, so devices that complete the same occurrence offline converge.

#### Scenario: Weekly task hidden until its day
- **WHEN** a task with `every monday` due 2026-10-19 and the start `2026-10-17` is completed on 2026-10-19
- **THEN** the series is due 2026-10-26 with the start `2026-10-24`, so it is deferred again until the Saturday before

#### Scenario: Evening routine
- **WHEN** a task with `every day` due today and the evening flag is completed
- **THEN** the series is due tomorrow with the evening flag still set, and the completed record carries the flag

#### Scenario: Parking ends the series
- **WHEN** the user parks a recurring task in Someday
- **THEN** its due date and rule are cleared in one batch, as clearing the due date does, and no next occurrence is scheduled

### Requirement: Repeat presets
The Repeat segment of the When popover SHALL show the current rule in words when one is set (see "A rule reads in the interface language"), then the presets Every day, Every weekday, Every week on the due date's weekday, Every month on the due date's day, Every year on the due date's day and month, and Custom…, which opens the full rule editor in place. A preset SHALL write the same rule the full editor writes for it. Without a due date, the presets SHALL name today's weekday and day. Offline, a preset SHALL apply at once and converge like any other rule edit.

#### Scenario: Weekly preset
- **WHEN** a task is due Thursday 2026-10-22 and the user chooses "Every week on Thursday"
- **THEN** the task repeats weekly on Thursday, and the segment reads "Every week on Thursday" above the presets

#### Scenario: Custom rule
- **WHEN** the user chooses Custom…
- **THEN** the full rule editor opens inside the segment with the current rule, and nothing is written until it is changed

#### Scenario: Offline preset
- **WHEN** the device is offline and the user chooses Every day
- **THEN** the rule applies locally at once, and syncs with the usual last-writer-wins rule when the device is back online

### Requirement: Projected occurrences in the calendar
While the device's "Show repeating occurrences" switch is on, Day and Week SHALL draw, for every open recurring task they would show, the occurrences that follow its current one inside the shown range: computed on the device from the series row and its occurrence records with the calculator Plan uses (the same dates on every device, offline included), stopped by the rule's end condition, at most 31 per series per range, and never written as an operation, row or cache. A timed projection SHALL be a block at its time sized by the series' estimate, drawn as a dashed outline without a fill, its title in the faint tone; a date-only projection SHALL be a line of faint text with the repeat mark in the day's all-day row, without a box. A projection SHALL be announced as projected with its date. No projection SHALL be drawn on or before the current occurrence, nor before today. The series itself SHALL stay one ordinary block or row on its current date, with the repeat mark. The Month SHALL draw no projection in its cells at any width; the focused day's list under a phone's Month and the Week agenda below 640 px SHALL list projections as dimmed rows after the day's tasks, and the Month's per-day counts SHALL count tasks only.

#### Scenario: Weekday study sessions
- **WHEN** "Study" repeats `every weekday` at 18:00 with a 60-minute estimate, is due Monday the 12th, and the user opens that Week
- **THEN** Monday shows "Study" as an ordinary block at 18:00, and Tuesday to Friday show dashed, unfilled "Study" outlines at 18:00 marked as projected

#### Scenario: A daily task in the Week's all-day row
- **WHEN** "Read ten pages" repeats daily without a time and is due today, Friday
- **THEN** Friday lists it as an ordinary row with the repeat mark, and Saturday and Sunday show "Read ten pages" as faint text with the repeat mark and no box

#### Scenario: A habit on the month
- **WHEN** a habit with `every mon, wed, fri` is due Wednesday the 14th and the user opens the Month on a 1280 px screen
- **THEN** the 14th lists the habit as a row with the repeat mark, and no later cell lists it

#### Scenario: End condition
- **WHEN** a task with `every day for 5 times` has three completed occurrences and is due today
- **THEN** the Week draws one projection, tomorrow, and none after it

#### Scenario: Same projections offline on two devices
- **WHEN** two devices hold the same rows for a series with `every 2 weeks`, one of them offline
- **THEN** both draw the projections on the same days, and no operation about them is queued or uploaded

#### Scenario: Switch off on this device
- **WHEN** the user turns off "Show repeating occurrences" in the calendar's menu and reloads
- **THEN** Day and Week show each series on its current date only, the Plan still draws its projections, and another device of the same account keeps its own setting

#### Scenario: Phone week
- **WHEN** the Week is opened on a 390 px screen with a daily series due today
- **THEN** each following day of the agenda lists the series as a dimmed row with the repeat icon after that day's tasks, and nothing overflows horizontally

### Requirement: Projections in the calendar capacity
The planned total of a Day or Week column and of a Month cell SHALL add the estimates of the projections it draws, and its tooltip SHALL name them separately ("45m repeating"). A projection without an estimate SHALL count as zero and join the count of items without an estimate. Projections that are not drawn SHALL NOT be counted.

#### Scenario: Weekly report in the week
- **WHEN** "Weekly report" repeats `every monday` with a 45-minute estimate, is due this Monday, and the user opens next week with the switch on
- **THEN** next Monday's planned total includes 45 minutes and its tooltip reads "45m repeating" among the sources

#### Scenario: Switch off
- **WHEN** the same week is opened with "Show repeating occurrences" off
- **THEN** next Monday's planned total does not include the 45 minutes

### Requirement: Opening a projected occurrence
A projected occurrence in Day, Week, Month or Plan SHALL be reachable with Tab and SHALL NOT be selectable with `j` and `k`. Activating it with a click, a tap or Enter SHALL open the occurrence panel for its date (see "Occurrence panel scope"). Dragging it and its menu SHALL follow "Act on one occurrence"; for a viewer of a shared project, and for a completion-relative series, a projection SHALL NOT be draggable, completable or a drop target.

#### Scenario: Open from the keyboard
- **WHEN** the user tabs onto the projected "Study" block of Thursday and presses Enter
- **THEN** the detail panel opens on This occurrence for Thursday 15 October, showing the series' fields and the Complete and Skip actions

#### Scenario: Drag does nothing
- **WHEN** a viewer of the shared project drags a projected block to another slot
- **THEN** the drag does not start and no operation is queued

### Requirement: Repeating occurrences in Upcoming
Upcoming SHALL offer "Show repeating occurrences" in its page menu, off by default and kept per device. While it is on, Upcoming SHALL list, under each day heading of the next 14 days after today, the projected occurrences of open recurring tasks falling on that day, as dimmed read-only rows with the repeat icon after the day's tasks, with a note on the last such day naming the date up to which they are shown. The rows SHALL follow "Opening a projected occurrence" and SHALL NOT be counted in Upcoming's task counts.

#### Scenario: Turned on
- **WHEN** a task repeats `every day`, is due tomorrow, and the user turns on "Show repeating occurrences" in Upcoming
- **THEN** Tomorrow lists the task as an ordinary row, each of the following 13 days lists it as a dimmed projected row, and the last of them notes "Repeating tasks shown up to" that date

#### Scenario: Default off
- **WHEN** a new device opens Upcoming
- **THEN** no projected row is listed

### Requirement: Occurrences for integrations
`GET /api/v1/tasks/{id}/occurrences` SHALL list a recurring task's occurrences in an inclusive date range (`from` defaulting to today, `to` to 30 days after `from`, at most 366 days) as floating dates with the series' time and zone and a state (`current` for the series' due date, `projected` otherwise), computed with the server's port of the shared calculator so it matches every device. The route SHALL require a signed-in session or a token with read access. The CLI SHALL print the same list with `ot task occurrences <id>`, and the agent tools' output for a recurring task SHALL carry its next three projected dates.

#### Scenario: List a month of sessions
- **WHEN** a script calls `GET /api/v1/tasks/<study>/occurrences?from=2026-10-12&to=2026-10-18` for "Study" with `every weekday` at 18:00 due 2026-10-12
- **THEN** the answer lists 12 October as `current` and 13 to 16 October as `projected`, each at 18:00

#### Scenario: Not signed in
- **WHEN** a request without a session or token calls the route
- **THEN** it is answered 401 and nothing is computed

#### Scenario: Not a recurring task
- **WHEN** the route is called for a task without a rule, or with `from` after `to`, or with a range of 400 days
- **THEN** the answer is 400 with `not_recurring` for the first and `invalid_input` for the others

#### Scenario: Same dates as the app
- **WHEN** the route and a device compute the occurrences of the same series and range
- **THEN** they list the same dates for every case in the shared occurrence vectors

### Requirement: Occurrence records
Acting on one occurrence of a series alone SHALL write that occurrence's record: a task with the id derived from the series id and the occurrence date, `series_id` set to the series, no rule, the series' other fields as completion records copy them (with the due on the occurrence date and the deadline and start shifted by as many days as the occurrence date is from the series' due date), and the additive date field `occurrence_date` holding the occurrence date it stands for, written in the same batch that creates the record. A record SHALL be open (moved or edited, still to do), done, or skipped (`completed_at` and `skipped` set). `occurrence_date` SHALL be rejected as invalid on a task without `series_id`, when it is not a `YYYY-MM-DD` date, and when it would change a value already set. A record without `occurrence_date` (written before this field existed) SHALL be read as standing for its due date. Records SHALL be written offline and converge like completion records: devices acting on the same occurrence write the same id, and per-field last-writer-wins keeps the later batch.

#### Scenario: Move Wednesday's session
- **WHEN** "Study" repeats `every weekday` at 18:00, is due Monday 12 October, and the user moves the occurrence of Wednesday 14 October to 19:00
- **THEN** a record with `occurrence_date` 2026-10-14 is due 14 October at 19:00, the series is still due 12 October, and no other occurrence changes

#### Scenario: Same occurrence on two offline devices
- **WHEN** device A moves the occurrence of the 14th to 19:00 and device B completes the occurrence of the 14th, both offline, and both sync
- **THEN** every device holds one record for the 14th, whose state and due are those of the batch written with the greater timestamp

#### Scenario: Invalid occurrence date
- **WHEN** a client writes `occurrence_date` on a task without `series_id`, or changes the `occurrence_date` of an existing record
- **THEN** the write is rejected as invalid and the task is unchanged

#### Scenario: Record from before the field
- **WHEN** a completed record written before this change has no `occurrence_date` and is due 5 October
- **THEN** it is read as the record of 5 October and counts towards `for N times` as before

### Requirement: Exceptions come from the records
The exception dates of a series SHALL be the occurrence dates of its records, whatever their state. No projection SHALL be drawn on an exception date, and moving the series to its next occurrence (by completion, skip or "This occurrence only") SHALL go to the first occurrence date after the current one that is not an exception. No list of exceptions SHALL be stored on the series. A device that may edit a series and finds it due on one of its exception dates SHALL write the series' due date, and the deadline and start that move with it, to the next date that is not an exception; the server SHALL apply the same rule before it completes a series. Because the value is a function of synced rows, devices that repair concurrently SHALL converge. A date change in the app that would put a series with a calendar rule on one of its exception dates (When, a drag in Day, Week, Month, Plan or Upcoming, a drop on Today, Triage, the re-plan and the bulk and group Due actions) SHALL leave that series as it is: changing one task, it SHALL write nothing and SHALL say in a toast, instead of "Date changed", that the date is already done, was skipped or was moved; changing several, it SHALL change the others and the toast SHALL add how many were not moved. A date change in When that moves a series SHALL move its start and deadline by the same number of days as the due date. The check SHALL read the rows on the device, offline included, so there is nothing to converge. A write the server applies on its own behalf (the REST API and the `ot` CLI through it, the assistant tools over MCP and `/api/v1/agent`) that leaves an existing series with a calendar rule due on another date than before, and on one of its exception dates, SHALL be refused as a whole with nothing stored: the REST API SHALL answer `409 series_date_taken` with a message naming the date and whether it is already done, was skipped or was moved, the CLI SHALL print that message, and the assistant tools SHALL answer a tool error with that code, the date and the record's state. The server SHALL judge the rows as the write leaves them, so a write that also removes the record of that date SHALL be accepted. Ops a device sends through sync SHALL never be refused for this, so a device's offline edits converge through the repair.

#### Scenario: Completed early, then the series rolls past it
- **WHEN** a series with `every mon, wed, fri` is due Monday the 12th, the user completes Wednesday the 14th early, and later completes Monday
- **THEN** the series is due Friday the 16th, and Wednesday is listed once in Completed

#### Scenario: Two exceptions on two offline devices
- **WHEN** device A skips the occurrence of the 14th and device B moves the occurrence of the 16th, both offline, and both sync
- **THEN** every device shows neither the 14th nor the 16th as a projection and shows the moved occurrence on its new date

#### Scenario: Repair after a late record
- **WHEN** device A, offline, completed the 14th early, and device B completed the current occurrence of the 12th and moved the series to the 14th before receiving A's record
- **THEN** after both sync, the series is due the 16th on every device, written by whichever device repaired first, and Completed holds the 12th and the 14th once each

#### Scenario: Viewer does not repair
- **WHEN** a viewer of a shared project receives a series due on one of its exception dates
- **THEN** the viewer's device writes nothing, and the series moves when a member who may edit it syncs

#### Scenario: Moved back onto a done occurrence
- **WHEN** a series with `every sunday` at 08:00 is due 6 December with its start on 6 December, 29 November is done, and the user picks 29 November in When with All occurrences selected
- **THEN** nothing is written, the toast says 29 November is already done, and the series stays due 6 December with its start on 6 December

#### Scenario: Moved to a free earlier date
- **WHEN** the same series is moved to 22 November, which has no record
- **THEN** the series is due 22 November with its start on 22 November, and the toast says "Date changed"

#### Scenario: Several tasks dropped on a done occurrence
- **WHEN** the same series and a task "Call Ana" are dropped together on 29 November in Upcoming
- **THEN** "Call Ana" is due 29 November, the series stays due 6 December, and the toast says "Date changed · 1 not moved"

#### Scenario: The API moves a series onto a done occurrence
- **WHEN** the same series is due 6 December and a script sends `PATCH /api/v1/tasks/{id}` with `due` 29 November and a new title
- **THEN** the answer is `409 series_date_taken` saying 29 November is already done, and the series keeps its date and its title

#### Scenario: An assistant moves a series onto a skipped occurrence
- **WHEN** 13 December of the same series was skipped and an assistant calls `schedule_tasks` with that date
- **THEN** the tool answers the error `series_date_taken` naming 13 December as skipped, and nothing is written

#### Scenario: The API moves a series to a free date
- **WHEN** a script moves the same series to 22 November, which has no record
- **THEN** the series is due 22 November

#### Scenario: A device syncs a move made offline
- **WHEN** a device that was offline sends through sync a change that put the series on 29 November
- **THEN** the server stores it, and the next device that may edit the series moves it to the next free date

### Requirement: Act on one occurrence
For a series with a calendar rule, anyone who may edit it SHALL be able to complete, skip or move any occurrence from the current one on, and edit its fields alone, offline: from a projection's menu (Open, Complete this occurrence, Skip this occurrence, Move to…), by dragging a projection in Day, Week, Month or Plan (moves that occurrence only, offered with Undo), and from the occurrence panel. Completing a future occurrence SHALL write a done record and leave the series on its current date; skipping it SHALL write a skipped record; moving or editing it SHALL write an open record. "Delete this occurrence" and deleting an open record SHALL write the skip, never a deletion. Undo of a skip SHALL turn the record into an open occurrence on its date. Acting on the current occurrence SHALL also move the series to its next free date. A projection of a completion-relative series, and any projection for a viewer, SHALL offer Open only. A projection's menu SHALL open with the context key, `Shift+F10` and a long press.

#### Scenario: Skip next Monday's report
- **WHEN** "Weekly report" with `every monday` is due Monday the 12th and the user chooses Skip this occurrence on the projection of the 19th
- **THEN** no projection is drawn on the 19th, nothing is added to Completed, the series is still due the 12th, and after the 12th is completed the series is due the 26th

#### Scenario: Drag a projection
- **WHEN** the user drags the projected "Study" block of Wednesday 18:00 to Wednesday 19:00
- **THEN** an open "Study" occurrence is due Wednesday at 19:00 at once, the 18:00 projection is gone, a toast offers Undo, and Thursday's projection is unchanged

#### Scenario: Complete a future occurrence offline
- **WHEN** the device is offline and the user completes the projected occurrence of Thursday the 15th
- **THEN** the 15th appears in Completed at once, the series stays due on its current date, and the record is uploaded on the next sync

#### Scenario: Completion-relative series
- **WHEN** the user opens the menu of a projection of `every 3 days after completion`
- **THEN** it offers Open only

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens the menu of a projection or drags it
- **THEN** the menu offers Open only and the drag does not start

### Requirement: Occurrence panel scope
The detail panel of a recurring series, of a projection and of an occurrence record SHALL show a scope control under the title with "This occurrence" and "All occurrences", reachable with the keyboard and announced with its selected option. Opened from the series row it SHALL select All occurrences, where edits apply to the series. Opened from a projection or a record it SHALL select This occurrence, name the occurrence date, and apply edits to that occurrence's record, writing the record on the first edit. Choosing This occurrence on the series row and then editing SHALL write the current occurrence's record and move the series on. The control SHALL NOT appear on tasks without a rule that are not records.

#### Scenario: Edit one occurrence from the panel
- **WHEN** the user opens the projection of Wednesday the 14th and changes its title to "Study: exam prep"
- **THEN** a record of the 14th titled "Study: exam prep" exists, the series keeps the title "Study", and the panel stays on This occurrence

#### Scenario: Series row unchanged by default
- **WHEN** the user opens a recurring task from Today and renames it
- **THEN** the panel showed All occurrences, the series is renamed, and no record is written

#### Scenario: Not on a plain task
- **WHEN** the user opens a task without a rule
- **THEN** no scope control is shown

### Requirement: Occurrences through the API and CLI
`POST /api/v1/tasks/{id}/occurrences/{date}/complete`, `POST /api/v1/tasks/{id}/occurrences/{date}/skip` and `PATCH /api/v1/tasks/{id}/occurrences/{date}` SHALL complete, skip, or move and edit one occurrence as the app does, through the op log, and answer the record. They SHALL require a signed-in session or a token allowed to write tasks, and refuse read and agent tokens. They SHALL answer 400 `not_an_occurrence` for a date the series does not produce and has no record for, a date before the current occurrence, or a completion-relative series; 400 `not_recurring` for a task without a rule; 403 for a viewer; 404 for a task the caller cannot see. The occurrence list SHALL report records as `open`, `done` or `skipped` with their id. `ot task occurrence <id> <date> complete|skip|edit` SHALL do the same from the CLI. Today, from which a late series moves on and before which an occurrence is refused, SHALL be the user's logical today in the zone their devices last reported, as the app counts it, for these routes, the occurrence list, a split, a REST, CalDAV, public-page or assistant completion of a series; without a reported zone it SHALL be the server's local date (GitHub issue #3501).

#### Scenario: Skip from a script
- **WHEN** a script with a full token posts to `/api/v1/tasks/<report>/occurrences/2026-10-19/skip`
- **THEN** the answer is the skipped record of the 19th, and every device stops drawing the 19th after sync

#### Scenario: Read token refused
- **WHEN** a read token posts to the complete route
- **THEN** the request is refused and nothing is written

#### Scenario: Not an occurrence
- **WHEN** a script completes 2026-10-20, a Tuesday, of a series with `every monday`
- **THEN** the answer is 400 `not_an_occurrence` and nothing is written

#### Scenario: Today is the user's
- **WHEN** a device of a user at UTC−5 has synced, and at 21:30 their time on 22 December (the 23rd in UTC on the server) a script skips the occurrence of 21 December of a daily task
- **THEN** the series is due 22 December, the user's today, not 24 December

### Requirement: Split a series from an occurrence
For a series with a calendar rule, an editor SHALL be able to change it from an occurrence after the current one onward ("This and following"). The first such change SHALL write, in one batch offered with one Undo: the series' rule with its end replaced by `until` the day before that occurrence date; a new series, the piece, whose id is derived from the series id and that date, carrying the series' fields with the change applied, the additive `split_from` value `{series, date}`, the habit flag, the series' end condition, and a due date on the first occurrence of its rule from that date that is not an exception; copies of the series' relative reminders with derived ids; and the change on the series' open occurrence records dated on or after that date that still hold the previous value. Occurrences before that date, and done or skipped records on or after it, SHALL be unchanged. The split SHALL work offline; two devices splitting the same series at the same date SHALL converge on one piece whose fields follow per-field last-writer-wins. "This and following" SHALL NOT be offered on the current occurrence (an All-occurrences edit does the same there) nor for a completion-relative rule.

#### Scenario: Study at 19:00 from Wednesday
- **WHEN** "Study" repeats `every weekday` at 18:00, is due Monday the 12th, and the user changes the time to 19:00 under This and following on Wednesday the 14th
- **THEN** "Study" is still due the 12th at 18:00 with `every weekday until 2026-10-13`, a new "Study" series is due the 14th at 19:00 with `every weekday`, and Tuesday the 13th still shows its 18:00 projection

#### Scenario: Same split on two offline devices
- **WHEN** two devices offline split the same series at the 14th, one changing the time and the other the title, and both sync
- **THEN** every device holds one piece starting on the 14th with both changes

#### Scenario: Moved occurrence after the split keeps its own time
- **WHEN** Thursday the 15th had been moved alone to 20:00 before the series was changed to 19:00 from the 14th
- **THEN** Thursday's occurrence stays at 20:00 and is not projected again by the piece

#### Scenario: Undo
- **WHEN** the user presses Undo on the toast after a split
- **THEN** the series has its previous rule again, the piece is gone, and no occurrence changed

### Requirement: Pieces of one lineage
A task SHALL have an optional `split_from` value holding a series id and a date, stored as one whole value, set when the piece is created, and rejected as invalid when it is not that shape, when the series is outside the task's sharing scope, when the task has no rule, or when it would change a value already set. The pieces of a lineage (the root series and every task whose `split_from` chain leads to it), ordered by their dates, SHALL each produce occurrences from their own date until the day before the next piece's date, and never after their own `until`; records of earlier pieces dated on or after a piece's date SHALL be exceptions of that piece. A device that may edit a piece whose stored `until` is later than that derived end, or missing, SHALL write the derived `until`, so every device converges. `for N times` SHALL count the done and open records of the whole lineage, earlier pieces' remaining occurrences first. The panel of a piece SHALL say which series it continues and from when, and the earlier series which piece continues it.

#### Scenario: Two splits at different dates offline
- **WHEN** device A splits a daily series at the 14th and device B splits it at the 20th, both offline, and both sync
- **THEN** the root runs to the 13th, A's piece from the 14th to the 19th, B's piece from the 20th, with no date shown twice, and the root's and A's rules carry those `until` dates on every device

#### Scenario: Twenty sessions stay twenty
- **WHEN** a series `every weekday for 20 times` with 8 done records is split from its 11th occurrence
- **THEN** the current occurrence and the projections of the old series and the piece number 12 together, the last on the date the series would have ended on

#### Scenario: Continues from
- **WHEN** the user opens the piece made on the 14th
- **THEN** the panel reads "Continues Study from 14 October" with a link to the earlier series, whose panel reads "Continues as Study from 14 October"

### Requirement: End a series from an occurrence
A projection's menu SHALL offer "Delete this and following" to editors, which SHALL set the series' rule to end the day before that occurrence (`until`), offline, with Undo, and create no piece. Records on or after that date SHALL stay as they are.

#### Scenario: Stop after the course ends
- **WHEN** "Spanish class" repeats `every tuesday`, is due the 13th, and the user chooses Delete this and following on the projection of 15 December
- **THEN** the rule becomes `every tuesday until 2026-12-14`, no projection is drawn from 15 December on, and one Undo restores the rule

### Requirement: This and following in the occurrence panel
The occurrence panel's scope control SHALL offer "This and following" between "This occurrence" and "All occurrences" on a projection or record of an occurrence after the current one, for a calendar rule and a user who may edit the series. Choosing it and editing a field SHALL perform the split; the panel SHALL then show the piece with All occurrences selected and a toast naming the date with Undo.

#### Scenario: Option offered
- **WHEN** an editor opens the projection of Wednesday the 14th of a weekday series due Monday the 12th
- **THEN** the scope control offers This occurrence, This and following and All occurrences, with This occurrence selected

#### Scenario: Not on the current occurrence
- **WHEN** the user opens the series row due Monday the 12th
- **THEN** the scope control offers This occurrence and All occurrences only

### Requirement: Split through the API and CLI
`POST /api/v1/tasks/{id}/split` with `from` (an occurrence date after the current one) and `changes` (task fields) SHALL split the series as the app does, through the op log, and answer the piece. It SHALL require a signed-in session or a token allowed to write tasks and refuse read and agent tokens. It SHALL answer 400 `not_an_occurrence` when `from` is not a later occurrence date or the rule is completion-relative, 400 `not_recurring` for a task without a rule, 400 `invalid_input` for invalid changes, 403 for a viewer and 404 for a task the caller cannot see. `ot task split <id> --from <date>` SHALL do the same from the CLI.

#### Scenario: Split from a script
- **WHEN** a script posts `{"from": "2026-10-14", "changes": {"due": {"date": "2026-10-14", "time": "19:00"}}}` to the split route of a weekday series due 2026-10-12 at 18:00
- **THEN** the answer is the piece due 2026-10-14 at 19:00 with `split_from` naming the series and that date, and the series' rule ends on 2026-10-13

#### Scenario: Not signed in
- **WHEN** the route is called without a session or token
- **THEN** it is answered 401 and nothing is written

#### Scenario: Split at the current occurrence
- **WHEN** a script posts `from` equal to the series' due date
- **THEN** the answer is 400 `not_an_occurrence` and nothing is written

### Requirement: All occurrences including past ones
While the panel shows a series on All occurrences to a user who may edit it, and the series has a past to affect (an earlier piece of its lineage, or a done or skipped occurrence record of the series or of an earlier piece), the panel SHALL show a second choice "Only future ones" or "Also past ones", reachable with the keyboard, announced with its selected option, at least 44 px tall on touch screens, with Only future ones selected each time the panel opens the series. Without a past to affect it SHALL NOT be shown. Only future ones SHALL keep the behaviour of "Series edits and detached occurrences". An edit made with Also past ones SHALL, in the same batch as the series' own change and with one Undo:
- write the new title, notes, labels, project (with its section) and priority to every done and skipped record of the series and to every record of its earlier pieces whose value of that field still equals that of the record's own series before the edit;
- write those fields to every earlier piece, a new due time and zone on each earlier piece's own due date, and a new calendar rule to each earlier piece with that piece's end kept;
- carry to the earlier pieces' open records what an All-occurrences edit carries to open records.

It SHALL never change a record's completion, skip, occurrence date or due date, never write a time or a rule to a record, and never change a later piece. The batch SHALL be planned from local rows and written locally first, so it works offline, and converge per field by last-writer-wins like any edit. On an encrypted account the device SHALL write the records' content fields encrypted for each record.

#### Scenario: Fix a typo in every session
- **WHEN** "Spansh class" `every tuesday` has done records on the 6th and 13th and a skipped record on the 20th, and the user chooses Also past ones and renames it "Spanish class"
- **THEN** the series and all three records are titled "Spanish class", the records keep their dates and their done and skipped states, and one Undo restores every title

#### Scenario: Across a split
- **WHEN** "Study" `every weekday` at 18:00 was split from the 14th to 19:00, the earlier series has a done record of the 12th, and the user opens the piece, chooses Also past ones and sets priority 1
- **THEN** the piece, the earlier series and the record of the 12th have priority 1, the earlier series keeps 18:00 and its `until`, and the record keeps its date and completion

#### Scenario: A new time stays off past dates
- **WHEN** the user chooses Also past ones on the piece of a split weekday series and changes its time to 07:00
- **THEN** the earlier series' due time becomes 07:00 on its own date, and no done or skipped record's due changes

#### Scenario: An occurrence changed on its own keeps its value
- **WHEN** the done record of the 13th was renamed "Study: mock exam" and the user renames the series "Spanish" with Also past ones
- **THEN** the other done records are titled "Spanish" and the record of the 13th keeps "Study: mock exam"

#### Scenario: No past, no question
- **WHEN** the user opens a series that was never split and has no done or skipped record
- **THEN** only the scope control is shown

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens a series with done records
- **THEN** the second choice is not shown

### Requirement: Ordinal weekday of the month in calendars
A rule `every Nth weekday` SHALL be served to calendar clients as `RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=N` (N from 1 to 4, `-1` for `every last weekday`), and an inbound RRULE of that form, in any order of its parts and days, SHALL become that rule. Any other `BYSETPOS` SHALL stay outside the grammar. The rule is an ordinary field value: set offline it SHALL sync and converge by last-writer-wins like any rule.

#### Scenario: Served and read back
- **WHEN** a task with `every 2nd weekday` is fetched over CalDAV and the client sends `RRULE:FREQ=MONTHLY;BYSETPOS=2;BYDAY=FR,TH,WE,TU,MO` back
- **THEN** the task is served with `RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=2` and keeps the rule `every 2nd weekday`

#### Scenario: Unsupported position
- **WHEN** a client sends `RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=5`
- **THEN** the grammar cannot express it and the task is handled like any other unsupported RRULE

### Requirement: Rules a 1.0 client reads
Every writer of a rule (quick add, the repeat field, REST, the AI assistant tools, CalDAV, the importer, the Markdown vault and a series split) SHALL store a rule in the form a 1.0 client reads whenever one gives the same dates: `every N weeks on` a single weekday, for a task whose due date at write time falls on that weekday, SHALL be stored as `every N weeks`, with its `until` or `for N times` end. A rule on several weekdays with N above 1, on a weekday the due date is not on, or on a task without a due date SHALL keep the `every N weeks on` form. The web app and the Go server SHALL do this through one function each, checked against shared vectors, so the stored rule is the same whichever device or route writes it; it is computed locally from the write's own fields, works offline and converges like any rule.

#### Scenario: Every other Saturday due on a Saturday
- **WHEN** a task due Saturday 2026-11-07 gets the rule `every 2 weeks on saturday`
- **THEN** the stored rule is `every 2 weeks`, and completing the task makes it due 2026-11-21

#### Scenario: Due date on another weekday
- **WHEN** a task due Wednesday 2026-11-04 gets the rule `every 2 weeks on saturday`
- **THEN** the stored rule is `every 2 weeks on saturday`

#### Scenario: CalDAV rule on its start date
- **WHEN** a CalDAV client sends a VTODO with `RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=SA` whose DTSTART or DUE is Saturday 2026-11-07
- **THEN** the stored rule is `every 2 weeks`

#### Scenario: Several weekdays
- **WHEN** a task due Monday 2026-11-02 gets the rule `every 3 weeks on monday, thursday`
- **THEN** the stored rule is `every 3 weeks on monday, thursday`

### Requirement: A rule reads in the interface language
Wherever the web app shows a task's repeat rule as text (the Repeat segment of the When popover, the task's facts line, the Repeats chip of quick add and a proposed change in the assistant's review), it SHALL show the rule in words of the interface language, built from the parsed rule: the interval or pattern, then "after completion", the end date in the user's date format or the number of times when the rule has them. On its own line the rule SHALL start with a capital letter where the language has one; after other words (the facts line, the chip) it SHALL start small. Weekday and month names SHALL be those of the interface language, and an ordinal SHALL agree with its weekday where the language requires it. The stored rule SHALL stay the canonical English form and the Repeat field SHALL keep showing and accepting that form; a rule the app cannot parse SHALL be shown as stored. The words SHALL be derived on the device, offline included, and SHALL be written nowhere, so there is nothing to converge beyond the rule itself.

#### Scenario: Dutch
- **WHEN** the interface language is Dutch and a task's rule is `every 3 days after completion`
- **THEN** the Repeat segment reads "Om de 3 dagen na voltooiing", the task's facts line "om de 3 dagen na voltooiing", and the stored rule is unchanged

#### Scenario: Ordinal weekday
- **WHEN** the interface language is Italian and a task's rule is `every last sunday`
- **THEN** the rule reads "Ogni mese l’ultima domenica"

#### Scenario: Several weekdays every other week
- **WHEN** the interface language is English and a task's rule is `every 2 weeks on monday, thursday`
- **THEN** the rule reads "Every 2 weeks on Monday and Thursday"

#### Scenario: Ends
- **WHEN** the interface language is English and a task's rule is `every week for 10 times`
- **THEN** the rule reads "Every week, 10 times"

#### Scenario: Quick add
- **WHEN** the interface language is German and the user types "Filter wechseln jeden Montag" in quick add
- **THEN** the Repeats chip reads "jede Woche am Montag" and the task is created with the rule `every monday`

#### Scenario: A rule of a newer version
- **WHEN** a task's stored rule does not parse on this device
- **THEN** the rule is shown as stored

#### Scenario: Offline
- **WHEN** the device is offline and the user changes the interface language
- **THEN** every rule reads in the new language, and nothing is written or uploaded

#### Scenario: Several days of the month
- **WHEN** the interface language is English and a task's rule is `every 1st, 10th`
- **THEN** the rule reads "Every month on days 1 and 10"

### Requirement: The Repeat field reads the user's languages
The task's Repeat field SHALL accept a rule written in the stored English grammar, in every interface language, and SHALL also accept a repeat phrase in the languages quick add reads on the device (the device's chosen quick-add languages, else the interface language and the browser's languages, English always), read with the same vocabulary and rules as quick add. Either way the canonical English rule SHALL be what is stored. A text SHALL be accepted only when all of it is one rule: a phrase with other words around it, a phrase with a start date, and a phrase the grammar cannot express SHALL be refused with the existing message and the previous rule kept. While a rule is typed in the user's language the preview of the next occurrences SHALL show as for an English rule. After a change the field SHALL show the stored rule, and the rule in words of the interface language SHALL show above the presets. Reading SHALL happen on the device, offline included, and the write SHALL be the ordinary rule edit, converging as it does.

#### Scenario: Dutch
- **WHEN** the interface language is Dutch and the user types `elke vrijdag` in a task's Repeat field and presses Enter
- **THEN** the task's rule is `every friday`, the field shows `every friday` and the line above reads "Elke week op vrijdag"

#### Scenario: After completion
- **WHEN** the interface language is Dutch and the user types `elke 3 dagen na voltooiing`
- **THEN** the preview shows the next three dates, and Enter stores `every 3 days after completion`

#### Scenario: English still works
- **WHEN** the interface language is German and the user types `every 2nd tuesday`
- **THEN** the rule is stored as `every 2nd tuesday`, as before

#### Scenario: Not a rule
- **WHEN** the user types `elke blursdag`, or `Filter vervangen elke vrijdag`, or `every day from monday`
- **THEN** the field says it is not a rule it understands, and the task keeps its previous rule

#### Scenario: A language that is not active
- **WHEN** the device reads only German and English and the user types `elke vrijdag`
- **THEN** the text is refused

#### Scenario: Offline
- **WHEN** the device is offline and the user types `jeden Montag` in the Repeat field
- **THEN** the rule `every monday` applies at once and is uploaded when the network returns

### Requirement: Latest occurrence without catch-up
The recurrence calculators SHALL give, for a calendar rule, the last occurrence strictly after a due date and on or before a given date, bounded by `until`, or none; interval rules SHALL count from the due date so month ends do not drift, and rules repeating after completion SHALL have none. The Go and TypeScript calculators SHALL agree on shared vectors.

#### Scenario: Missed days
- **WHEN** a daily rule's due date is December 1 and the date asked is December 4
- **THEN** the latest occurrence is December 4

#### Scenario: Month end
- **WHEN** a monthly rule's due date is January 31 and the date asked is March 30
- **THEN** the latest occurrence is February 28

### Requirement: A weekday of the month every N months
The rule grammar SHALL also read `every N months on [the] <ordinal> weekday` and `every N months on [the] <ordinal> <weekday name>` (ordinals `1st` to `4th` or `last`, as words or with a suffix), stored as `every N months on the last weekday` or `every N months on the 2nd tuesday`; with N = 1, or as `every month on …`, it SHALL be stored as the monthly rule (`every last weekday`). The rule SHALL repeat on that day in every Nth month counted from the month of the current due date, also when catching up; a task without a due date SHALL get the nearest matching day. It SHALL be a calendar pattern, never completion-relative, and SHALL take `until` and `for N times`. CalDAV SHALL serve it as `FREQ=MONTHLY;INTERVAL=N` with its `BYDAY` (and `BYSETPOS` for the weekday of the month) and read that RRULE back as the rule. The rule is the existing string field, so it works offline and converges like any rule; a 1.0 device shows it as text.

#### Scenario: Every 6 months on the last weekday
- **WHEN** a task due Thursday 31 December 2026 has `every 6 months on the last weekday` and is completed on time
- **THEN** it is next due Wednesday 30 June 2027, then Friday 31 December 2027

#### Scenario: Due date before the rule's day
- **WHEN** the rule is set on a task due 13 December 2026 and the task is completed that day
- **THEN** it is next due 31 December 2026

#### Scenario: Catching up keeps the months
- **WHEN** a task with `every 6 months on the last weekday` due 30 June 2026 is completed on 10 February 2027
- **THEN** it is next due 30 June 2027

#### Scenario: Monthly spelled with an interval
- **WHEN** the user enters `every month on the last weekday` or `every 1 month on the 2nd tuesday`
- **THEN** the stored rule is `every last weekday` or `every 2nd tuesday`

#### Scenario: Read in the interface language
- **WHEN** the rule `every 6 months on the last weekday` is shown in German
- **THEN** it reads "Alle 6 Monate am letzten Werktag"

#### Scenario: Not after completion
- **WHEN** the user enters `every 6 months on the last weekday after completion`
- **THEN** the rule is refused as invalid and nothing is stored

### Requirement: Completion history of a repeating task
The panel and the page of a repeating task that is not a habit SHALL show, when any of its occurrences was completed, a read-only Completed section with their number and the day each was completed, newest first: the completion's own day after the user's day start, never the due date or the deadline. It SHALL list the five newest and offer Show all for the rest. Skipped occurrences and reopened ones SHALL not be listed. It SHALL read the occurrence records of the series' whole lineage on the device, so it works offline and shows a completion made on another device after sync.

#### Scenario: Newest first
- **WHEN** a weekly task was completed on 2 November, skipped on 9 November and completed on 16 November
- **THEN** its panel shows Completed 2 with 16 November above 2 November

#### Scenario: After completion
- **WHEN** a task that repeats every 3 months after completion was completed on 4 September and on 10 December
- **THEN** both days are listed

#### Scenario: Long history
- **WHEN** a task has been completed 12 times
- **THEN** the five newest days are shown with Show all (12), which shows all twelve

#### Scenario: Offline
- **WHEN** the device is offline and the user completes the task
- **THEN** the day appears at the top of the list at once

### Requirement: Recurring checklists
A task SHALL have the additive field `reopen_subtasks` (a boolean, false by default), converging by last-writer-wins and set offline by "Reopen subtasks when it repeats" under the rule in the detail panel of a repeating task that is not a habit, or by `create_tasks` and `update_tasks`. While it is true, every completion that moves the series to its next occurrence SHALL, in the same batch, reopen (write `completed_at` null on) each completed live descendant of the series that has no rule of its own: on the device, and on the server for the REST API, CalDAV, public links and pages, the assistant tools, rules and routines. Trashed subtasks SHALL stay in the Trash, and a subtask with its own rule SHALL follow it. One Undo SHALL take back the completion and the reopening together, and the reopening SHALL converge like any edit. A completion that ends the series SHALL reopen nothing.

#### Scenario: A weekly checklist
- **WHEN** "Weekly review" repeats every week, reopens its subtasks, and the user ticks "Empty the inbox" and "Plan the week" and then completes the review
- **THEN** the review moves to next week and both subtasks are open again, while a trashed subtask stays in the Trash

#### Scenario: Without the option
- **WHEN** the same review does not reopen its subtasks and is completed
- **THEN** the subtasks stay completed, as before

### Requirement: The last day every N months
The rule grammar SHALL also read `every N months on [the] last day`, stored as `every N months on the last day`; with N = 1, or as `every month on the last day`, it SHALL be stored as the monthly rule (`every last day`). The rule SHALL repeat on the last day of every Nth month counted from the month of the current due date, also when catching up, so a February occurrence does not move the later ones off the month's end; a task without a due date SHALL get the nearest last day of a month. Another ordinal with `day` (`on the 1st day`) SHALL be refused: a numbered day is `every 15th`. It SHALL be a calendar pattern, never completion-relative, and SHALL take `until` and `for N times`. CalDAV SHALL serve it as `FREQ=MONTHLY;INTERVAL=N;BYMONTHDAY=-1` and read that back as the same rule. The rule SHALL be shown in the interface language like the other rules, and the Go and TypeScript calculators SHALL agree on shared vectors.

#### Scenario: Every 6 months on the last day
- **WHEN** a task due 28 February 2027 has `every 6 months on the last day` and is completed on time
- **THEN** it is next due 31 August 2027, not 28 August

#### Scenario: Catching up keeps the months
- **WHEN** a task with `every 6 months on the last day` due 30 June 2026 is completed on 10 February 2027
- **THEN** it is next due 30 June 2027

#### Scenario: Monthly spelled with an interval
- **WHEN** the user enters `every month on the last day`
- **THEN** the stored rule is `every last day`

#### Scenario: Read in the interface language
- **WHEN** the rule `every 6 months on the last day` is shown in German
- **THEN** it reads "Alle 6 Monate am letzten Tag"

### Requirement: The next date after completing
When the person completes one repeating task (from a list, the panel, the calendar, a key or a native list screen) and its series moves on to a next occurrence, the completion toast SHALL read "“{title}” completed. Next: {when}", where {when} is the series' new due date in a row's words as of today (Tomorrow, a weekday within the week, otherwise a short date), with its time when it has one. The toast SHALL keep its Undo and any action it offers. The undo history and the feedback after Undo SHALL keep "“{title}” completed". Completing several tasks at once SHALL keep its count, and a series that ends with this completion SHALL show the plain completion toast. The date comes from the completion's own batch, so it shows offline; the completion converges as before.

#### Scenario: Weekly task
- **WHEN** today is Monday 2026-12-28 and the user completes "Bins out", repeating every Monday and due today
- **THEN** the toast reads "“Bins out” completed. Next: 4 Jan" with Undo

#### Scenario: Daily task with a time
- **WHEN** the user completes "Stretch", repeating every day at 08:00
- **THEN** the toast reads "“Stretch” completed. Next: Tomorrow 08:00"

#### Scenario: Undo keeps the plain name
- **WHEN** the user completes "Bins out" and then opens the command palette
- **THEN** it offers "Undo: “Bins out” completed"

#### Scenario: Last occurrence
- **WHEN** the user completes the last occurrence of a series that ends after 3 times
- **THEN** the toast reads "“{title}” completed" and names no next date

### Requirement: Scheduling a late occurrence
A new day picked in a Schedule sheet (the phone's date sheet, opened by a row's swipe, its menu's Schedule… or the task page's Do row, and the Schedule sheet of wider screens) for an open series that repeats on calendar dates and is due before today SHALL move only that occurrence, as "This occurrence only" does, in one step of undo history: the series SHALL keep its dates and stand on its next occurrence. A series that repeats after completion, a series that is not overdue, and Someday SHALL be written as before.

#### Scenario: A missed yearly task
- **WHEN** a task due 21 December 2026 repeats every year and, on 26 December, the user picks Today in its Schedule sheet
- **THEN** that occurrence is due 26 December, and the series' next date stays 21 December 2027

#### Scenario: Repeating after completion
- **WHEN** an overdue task repeats every 3 days after completion and the user picks Today
- **THEN** the task is due today as before

### Requirement: Repeat rules built with pickers
Custom… in the Repeat segment SHALL let the user build any rule of the stored grammar with choices alone, without typing: how often (a number and day, week, month or year) and whether it counts from completion; for weeks, one or more weekdays; for months, one or more days of the month, the last day, or an ordinal (first to fourth, or last) with a weekday or a working day; for years, its date or an ordinal weekday of a month; and the end (never, on a date, or after a number of times). The choices SHALL read as one sentence in the interface language whose words open them, with the next three dates under it, and SHALL write the same stored rule that typing the rule writes. A combination the grammar cannot store SHALL not be written. A rule the choices cannot show SHALL open as text, and the typed field SHALL stay available. Offline, a choice SHALL apply locally at once and converge like any other rule edit.

#### Scenario: Two days of the month
- **WHEN** the user opens Custom…, chooses every 1 month and the days 1 and 10
- **THEN** the task repeats on the 1st and the 10th of each month, the sentence reads "Every month on days 1 and 10, forever", and the next three dates are shown

#### Scenario: Every six months on the last working day
- **WHEN** the user chooses every 6 months on the last working day
- **THEN** the stored rule is the same one typing `every 6 months on the last weekday` stores

#### Scenario: Ends after a number of times
- **WHEN** the user chooses every week on Monday and ends after 10 times
- **THEN** the series stops after its tenth occurrence

#### Scenario: Typed rule still works
- **WHEN** a task's rule was typed as `every 2nd tuesday`
- **THEN** Custom… reads "Every month on the second Tuesday", and Type a rule instead shows the typed field

#### Scenario: A combination that cannot be stored
- **WHEN** the user chooses several days of the month every 2 months
- **THEN** nothing is written and the segment says it can't repeat like this yet

#### Scenario: Offline
- **WHEN** the device is offline and the user builds a rule with the choices
- **THEN** the rule applies locally at once and syncs like any other rule edit

### Requirement: Ordinal weekdays after a month or year count
Quick add and the Repeat field SHALL read an ordinal weekday after a count of months ("every 3 months on the first Sunday", "every other month on the last Monday") as that weekday of every N months, and after one year ("every year on the first Thursday in January", "every year on the last Saturday of March") as that weekday of the month named, January when none is named. A count of years with an ordinal weekday SHALL NOT be read as a rule. The web app and the server SHALL read the same phrases, pinned by the shared quick-add vectors.

#### Scenario: Once a year
- **WHEN** the person types "Annual checklist every year on the first Thursday in January"
- **THEN** the task repeats "every 1st thursday of january"

#### Scenario: Every other month
- **WHEN** the person types "Water filter every other month on the last Monday"
- **THEN** the task repeats "every 2 months on the last monday"

### Requirement: Skip from the row menu
The row menu of one open repeating task the user can edit SHALL offer Skip this occurrence beside Complete, doing what Shift+K does, with Undo. On a phone it SHALL be in the web row menu that More actions opens.

#### Scenario: Skip from a right-click
- **WHEN** the user right-clicks a task that repeats every day and chooses Skip this occurrence
- **THEN** the task moves to its next date without being completed

#### Scenario: Not repeating
- **WHEN** the user opens the row menu of a task that does not repeat
- **THEN** the menu has no Skip this occurrence

### Requirement: Count from the completion without typing
Under a rule that repeats every N days, weeks, months or years, the Repeat field SHALL show a checkbox, Count from the day it's completed, checked when the rule repeats after completion. Checking it SHALL store the same rule with "after completion"; clearing it SHALL store it without, each as one Undo entry. A rule of another kind, a habit and a completed task SHALL not show it.

#### Scenario: Every two weeks from completion
- **WHEN** a task repeats "every 2 weeks" and the user checks Count from the day it's completed
- **THEN** its rule reads "every 2 weeks after completion"
