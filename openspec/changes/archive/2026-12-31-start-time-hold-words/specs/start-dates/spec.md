## MODIFIED Requirements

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
