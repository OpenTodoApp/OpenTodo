# start-dates Specification

## Purpose
Lets a task say when it becomes relevant, separately from its due date: a start date defers it until that day, Someday parks it without a date, and This Evening sets it aside for tonight. Deferred and parked tasks stay out of the planning views and the counts until their time, and have views of their own.

## Requirements

### Requirement: Start and evening fields
A task SHALL have an optional `start`, which is null (default), a floating calendar date `YYYY-MM-DD`, or the word `someday`, and a boolean `evening` (default false). Both SHALL be additive task fields: validated like other fields, settable offline, synced as field operations, converging by per-field last-writer-wins, included in the export and the REST representation, and stored and forwarded untouched by a client without them.

#### Scenario: Default on creation
- **WHEN** a task is created with only a title
- **THEN** its start is null, evening is false, and no operation is written for either

#### Scenario: Invalid values rejected
- **WHEN** a client submits a start of `later`, `2026-02-30` or `2026-11-03T09:00`, or an evening of `"yes"`
- **THEN** the write is rejected as invalid and the task is unchanged

#### Scenario: Concurrent date and Someday converge
- **WHEN** device A defers a task until `2026-11-03` and device B parks it in Someday, both offline, and both sync
- **THEN** every device shows the start written with the greater timestamp, never a date and Someday at once

#### Scenario: Older client passes them through
- **WHEN** a device running a client that predates these fields receives a Someday task and edits its title
- **THEN** after sync the task is still in Someday with the new title on every device

### Requirement: Deferred tasks
A task whose start is a date after the viewer's local date SHALL be deferred: absent from Today, Upcoming, Anytime and the sidebar counts, and listed in its project view under **Later** with a "Starts" chip, except a task drawn as a span (below) showing the date: in a list grouped by section, in its own section after that section's active tasks, under a Later heading that is folded by default and shows its count, its open state remembered per device; otherwise in one Later group after the other tasks. In the project view a subtask SHALL be listed with its top-level task (OpenSpec `subtasks` "Subtasks in a project's Later group"): the subtasks of a deferred top-level task are in its Later under it, and a deferred subtask of an active parent stays under that parent. A deferred task with a do-on date after today SHALL be listed in Upcoming under that date, with a project or without, since Upcoming is a list by date; a task with a project stays in its project's Later as well. A deferred task without a project is not an Inbox task (OpenSpec `project-organization`); when it also has no do-on date it SHALL be listed in Upcoming under its start date with the "Starts" chip, so it is always reachable. A deferred task drawn as a span (OpenSpec `multi-day-tasks`) SHALL be listed in Upcoming once, under its start date, with its range chip, and in its project view SHALL stay among its section's active tasks (or the list's, without sections) with its range chip, never under Later; it is still absent from Today, Anytime and the sidebar counts until its first day. A task due or with a deadline today or earlier SHALL be in Today regardless of its start. Deferral SHALL be computed on the device from local data and SHALL change on the start day without any write.

#### Scenario: Deferred until next week
- **WHEN** today is 2026-10-14 and an open task without a project has the start `2026-10-21` and no due date
- **THEN** it is absent from Today, Anytime and the Inbox, the Inbox count does not include it, and Upcoming lists it under 21 October with `Starts 21 Oct`

#### Scenario: Deferred with a later due date
- **WHEN** a task is due 2026-10-24 with the start `2026-10-21` and today is 2026-10-14
- **THEN** Upcoming lists it under 24 October, and its project view shows it under Later

#### Scenario: Deferred without a project, done on its start day
- **WHEN** today is 2026-12-09 and an open task without a project has the start `2026-12-10` and the do-on date `2026-12-10`
- **THEN** Upcoming lists it under 10 December, and it is absent from Today, Anytime and the Inbox until that day

#### Scenario: Deferred parent with subtasks
- **WHEN** a top-level task with two open subtasks gets the start `2026-10-21` and today is 2026-10-14
- **THEN** its project view lists it under Later with both subtasks indented beneath it

#### Scenario: Hard date wins
- **WHEN** a task with the start `2026-10-21` has the deadline `2026-10-14` and today is 2026-10-14
- **THEN** it is listed in Today with its deadline countdown

#### Scenario: Start day arrives offline
- **WHEN** the device is offline and the local date advances to the task's start date
- **THEN** the task leaves Later and appears in Today without a reload or a write

#### Scenario: Deferred span in Upcoming
- **WHEN** a task is a span from 2026-10-21 to 2026-10-24 and today is 2026-10-14
- **THEN** Upcoming lists it under 21 October with `21–24 Oct` and not under 24 October, and its project view lists it among its section's tasks with `21–24 Oct`, not under Later

#### Scenario: Deferred in a section
- **WHEN** today is 2026-10-14 and, in the project "Home" listed by section, the section "Garden" holds "Water plants" and "Paint the fence" with the start `2026-10-21`
- **THEN** "Garden" lists "Water plants", then a folded "Later" heading with "1" inside the section, and no Later group is added at the end of the list; opening it shows "Paint the fence" with `Starts 21 Oct`, and it stays open on this device

#### Scenario: A span in a section
- **WHEN** today is 2026-11-19 and, in the project "Trip" listed by section, the section "Booking" holds "Call the hotel" and "Conference" as a span from 2026-11-24 to 2026-11-26
- **THEN** "Booking" lists "Call the hotel" and "Conference" with `24–26 Nov`, with no Later heading, and neither Today nor the sidebar counts include "Conference" before the 24th

#### Scenario: A start without a span still defers
- **WHEN** today is 2026-11-19 and "Renew passport" in the section "Booking" has the start `2026-11-24` and the do-on date `2026-11-30`, without span
- **THEN** it is under the section's folded Later with `Starts 24 Nov`, as before

### Requirement: Started tasks in Today
A task whose start is a date on or before the viewer's local date SHALL be active: listed in Today's group, after tasks due today, with a "Started" chip when the start date is past, until it is completed, parked, deferred again or its start is cleared. A task drawn as a span (OpenSpec `multi-day-tasks`) SHALL show the chip "until" with its do-on date instead of the "Started" chip. The sidebar's Today count SHALL include it. A started task with a later due date SHALL also keep its place in Upcoming, except a span, which Upcoming lists only under its start date.

#### Scenario: On the start day
- **WHEN** today is 2026-10-21 and an open task with no due date has the start `2026-10-21`
- **THEN** Today lists it in today's group and the Today count includes it

#### Scenario: Still open days later
- **WHEN** today is 2026-10-24 and that task is still open
- **THEN** Today still lists it with the chip `Started 21 Oct`

#### Scenario: Started and due later
- **WHEN** today is 2026-10-21 and a task has the start `2026-10-21` and is due 2026-10-24
- **THEN** it is listed in Today and under 24 October in Upcoming

#### Scenario: Span under way
- **WHEN** today is 2026-10-22 and a task is a span from 2026-10-21 to 2026-10-24
- **THEN** Today lists it with the chip `until 24 Oct` and Upcoming does not list it under 24 October

### Requirement: Someday
A task whose start is `someday` SHALL be parked: absent from Today, Upcoming, Anytime and the sidebar counts, listed in the Someday view and in its project's Later (in a list grouped by section, its own section's Later, as in "Deferred tasks") with a "Someday" chip; in the project view a subtask SHALL be listed with its top-level task (OpenSpec `subtasks` "Subtasks in a project's Later group"). A parked task without a project is not an Inbox task (OpenSpec `project-organization`). Parking from the app SHALL clear the due date in the same batch; giving a parked task a due or start date from the app SHALL un-park it in the same batch. A parked task dated by another client SHALL stay parked, except that a due date or deadline today or earlier puts it in Today.

#### Scenario: Park a scheduled task
- **WHEN** the user parks a task due 2026-10-16 with `every week` in Someday
- **THEN** in one batch the task's start becomes `someday`, its due date and rule are cleared, and it leaves Upcoming and appears in the Someday view

#### Scenario: Un-park by scheduling
- **WHEN** the user sets a due date on a parked task
- **THEN** in one batch the due date is written and the start becomes null, and the task returns to Upcoming or Today

#### Scenario: Park offline on two devices
- **WHEN** device A parks a task while device B, offline, moves its due date, and both sync
- **THEN** every device holds the start and the due value from the later edit of each field, and the task is shown as parked when the start is `someday`

#### Scenario: Parked in a shared project
- **WHEN** a member of a shared project parks one of its tasks
- **THEN** every member sees it parked after sync, because the start is a task field

### Requirement: Someday view
The client SHALL provide a Someday view, reachable from the sidebar and with `g` then `o`, listing every open parked task grouped by project with the tasks without a project first, under the heading OpenSpec `project-organization` "Move to the Inbox" gives them ("No project", since a parked task is not in the Inbox) and the standard task rows, rendered from local data. A task added from the Someday view with quick add SHALL be parked unless the line sets a date.

#### Scenario: Open Someday offline
- **WHEN** the device is offline and the user presses `g` then `o`
- **THEN** the parked tasks are listed by project from local data

#### Scenario: Capture in Someday
- **WHEN** the user adds `Learn Portuguese` in the Someday view
- **THEN** the task is created parked, without a project, and stays in the view

### Requirement: Anytime view
The client SHALL provide an Anytime view, reachable from the sidebar and with `g` then `n`, listing every open task that is not parked, not deferred, has no due date, no start date and no time sector (OpenSpec `time-sectors`), grouped by project with the tasks without a project first, under the heading OpenSpec `project-organization` "Move to the Inbox" gives them, rendered from local data. The Anytime view SHALL leave out tasks of archived projects like the other cross-project views.

#### Scenario: Undated and active
- **WHEN** an open task has no due date and no start, and another is deferred, and a third is due tomorrow
- **THEN** Anytime lists only the first

#### Scenario: Results follow sync
- **WHEN** Anytime is open and another device gives a listed task a due date, then this device syncs
- **THEN** the task leaves the view without a reload

#### Scenario: A sectored task is not Anytime
- **WHEN** an open task without a date has the sector This week
- **THEN** Anytime does not list it, and it leaves the view when the sector is set on another device and this device syncs

### Requirement: This Evening
In Today, tasks of today's group with `evening` set SHALL be listed under a **This Evening** heading after the other tasks of the day; overdue tasks SHALL stay in Overdue. Elsewhere an evening task SHALL show an evening chip. The flag SHALL be independent of the due time and SHALL be kept when the task is rescheduled.

#### Scenario: Evening group
- **WHEN** Today has three tasks due today, one of them with evening set, and no overdue task
- **THEN** the two others are listed first and the evening task under "This Evening"

#### Scenario: Rescheduled evening task
- **WHEN** an evening task due today is moved to tomorrow
- **THEN** it keeps the evening flag, shows the evening chip under Tomorrow in Upcoming, and returns to This Evening the next day

#### Scenario: Toggle offline
- **WHEN** the device is offline and the user toggles This Evening on a task due today
- **THEN** the task moves between the groups at once and the change uploads on the next sync

### Requirement: Setting when from the panel and the keyboard
The detail panel SHALL set the start inside the When popover: a Start segment offering Anytime (no start), a start date through the same date field and calendar as the due date, and Someday, with the evening part chosen in the Do on segment's time of day row. A task with a start SHALL show it as a part of the When line reading "from" with a future date, "since" with a past date, or "Someday". Viewers SHALL see the values as text. The date field SHALL refuse a start after the due date with a message and leave the task unchanged.

#### Scenario: Start after due refused
- **WHEN** a task is due 2026-10-16 and the user types `2026-10-21` into its start date field
- **THEN** the field says the start must be on or before the due date and the task's start is unchanged

#### Scenario: Start from the When control
- **WHEN** the user opens the Do on part of a task, switches to Start and picks a date next week
- **THEN** the popover closes on Close, the When line reads the due date and "from" with the start date, and no separate Start line exists in the panel

#### Scenario: Start in the past
- **WHEN** a task's start was two days ago
- **THEN** the When line reads "since" with that date

#### Scenario: Parked task
- **WHEN** a task is parked in Someday
- **THEN** the When line reads "Someday" and the Start segment shows Someday selected

#### Scenario: Evening without a switch
- **WHEN** day parts are off and the user opens the Do on segment of a task due Friday
- **THEN** Evening is one choice of the time of day row and no "This Evening" switch is shown

### Requirement: Start shortcuts in a list
In a list, `n` SHALL park or un-park the selected task, `Shift+N` SHALL open the inline start date field and `Shift+E` SHALL toggle This Evening.

#### Scenario: Defer from the list
- **WHEN** a task is selected, focus is not in a text field, and the user presses `Shift+N`, types `21/10` (with a day-month date format) and Enter
- **THEN** the task's start is `2026-10-21` and the row shows `Starts 21 Oct`

#### Scenario: Park with the keyboard
- **WHEN** a task is selected in a project view and the user presses `n`
- **THEN** the task moves to the Later group as parked, and pressing `n` again returns it to the active list with no due date

#### Scenario: Park in a section with the keyboard
- **WHEN** a task is selected in a section of a project listed by section and the user presses `n`
- **THEN** the task leaves the section's active tasks for that section's folded Later, whose count rises by one

### Requirement: Start segment quick choices
The Start segment of the When popover SHALL offer the quick choices Today, Tomorrow, Next week and Someday, each with the date it means (none for Someday), followed by the same worded date field and visible month calendar as the Do on segment. An empty start SHALL read "No start date", not a bare word before an empty field. Choosing Someday SHALL park the task exactly as the Someday control does today.

#### Scenario: Start next week
- **WHEN** the user opens the Start segment and chooses Next week
- **THEN** the task's start is the first day of next week in the user's week setting, and the When line reads "from" with that date

#### Scenario: Park from the segment
- **WHEN** the user chooses Someday in the Start segment
- **THEN** the task is parked in Someday and the When line reads "Someday"

#### Scenario: Empty start
- **WHEN** a task has no start date and the user opens the Start segment
- **THEN** the segment reads "No start date" above the quick choices, and no choice is selected

### Requirement: Start time
A task with a start date MAY have a `start_time`: null (default, the whole start day) or a floating wall time `HH:MM` from 00:00 to 23:59. It SHALL be an additive task field: validated like other fields, settable offline, synced as a field operation, converging by per-field last-writer-wins, included in the export and the REST representation, and stored and forwarded untouched by a client without it. It SHALL be read only while the start is a date. On its start day a task with a start time SHALL be deferred, as in "Deferred tasks", until the viewer's local time reaches it, and then active, as in "Started tasks in Today"; the change SHALL happen on the device without a write or a reload, within a minute of the time, offline too. A task due or with a deadline before today SHALL be in Today regardless of its start time; a task due or with a deadline today SHALL be in Today all day, unless the account turned on **Hide until start time** in Today’s Display options (`user_prefs.start_time_hold` `on`, synced, off by default), whose switch SHALL read under its name “Tasks due today appear at their start time.”: then one whose start is today at a time still ahead SHALL stay out of Today until that time. The Start segment of the When popover SHALL offer the time in the same time field as the due time, below the start date and only while the start is a date. The When line and the row's start chip SHALL show the time after the start date. Clearing the start or parking the task from the app SHALL clear the start time in the same batch; moving the start date SHALL keep it.

#### Scenario: Waits for its time
- **WHEN** it is 08:30 on 2026-10-21 and an open task with a project has the start `2026-10-21` and the start time `09:00`
- **THEN** it is absent from Today and the counts, and its project lists it under Later with `Starts 21 Oct 09:00`

#### Scenario: The time comes
- **WHEN** that view stays open, offline, until 09:00
- **THEN** within a minute the task leaves Later and appears in Today with `Started 21 Oct 09:00`, and no operation is written

#### Scenario: Set from the panel
- **WHEN** the user opens the Start segment of a task starting 2026-10-21 and types `9` in the time field
- **THEN** one operation sets the start time to `09:00`, and the When line reads "from" with the date and `09:00`

#### Scenario: No start date, no time field
- **WHEN** the user opens the Start segment of a task without a start date
- **THEN** no time field is shown

#### Scenario: Park drops the time
- **WHEN** a task starting 2026-10-21 at 09:00 is parked in Someday
- **THEN** one batch sets the start to `someday` and the start time to null

#### Scenario: Invalid time rejected
- **WHEN** a client submits a start time of `24:00`, `9am` or `2026-10-21T09:00`
- **THEN** the write is rejected as invalid and the task is unchanged

#### Scenario: Older client
- **WHEN** a device running a client that predates the field receives a task with a start time and edits its title
- **THEN** after sync the task keeps its start time on every device, and the older client lists it from the start of its start day

#### Scenario: Due today, starts later today
- **WHEN** it is 08:30 on 2026-10-21 and an open task is due `2026-10-21` with the start `2026-10-21` and the start time `23:59`
- **THEN** it is absent from Today and the counts until 23:59, and then in Today

#### Scenario: Overdue ignores the start time
- **WHEN** it is 08:30 on 2026-10-21 and an open task is due `2026-10-20` with the start `2026-10-21` and the start time `23:59`
- **THEN** it is in Today

#### Scenario: Due today, option off
- **WHEN** it is 08:30, Hide until start time is off, and a task is due today with the start today at 09:00
- **THEN** Today lists it

#### Scenario: Due today, option on
- **WHEN** the same task is shown with Hide until start time on
- **THEN** Today leaves it out until 09:00

#### Scenario: The switch says what it does
- **WHEN** someone opens Today’s Display options
- **THEN** the switch reads **Hide until start time** with “Tasks due today appear at their start time.” under it, on a phone too

### Requirement: Clear takes a task out of Someday

The date sheet of a task in Someday and its Do on popover SHALL offer Clear, which SHALL bring the task back from Someday without a date, as one step with Undo. Picking Someday again in the date sheet SHALL do the same.

#### Scenario: Clear on a task in Someday

- **WHEN** someone opens the date sheet of a task in Someday and taps Clear
- **THEN** the task is no longer in Someday and has no date, and Undo puts it back in Someday
