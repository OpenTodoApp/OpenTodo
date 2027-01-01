## MODIFIED Requirements

### Requirement: Habit flag
A task SHALL have an additive boolean `habit`, default false. The detail panel SHALL offer it for an open task with a recurrence rule, a calendar rule or one counted from completion ("A habit counted from its last check-in"). The flag SHALL be settable offline, synced as an ordinary field operation and SHALL converge by last-writer-wins. A task whose rule is removed SHALL keep the flag but show no habit statistics until it has a rule again.

#### Scenario: Turn a recurring task into a habit offline
- **WHEN** the device is offline and the user turns on "Track as a habit" on a task with `every day`
- **THEN** the streak and month history appear at once on that device, and the flag reaches the user's other devices on the next sync

#### Scenario: Not offered without a schedule
- **WHEN** the user opens a task without a rule
- **THEN** the habit switch is not offered, and a flag the task already carries changes nothing on screen

#### Scenario: Offered for a rule counted from completion
- **WHEN** the user opens a task with `every 3 days after completion`
- **THEN** the habit switch is offered

#### Scenario: Concurrent toggles
- **WHEN** device A turns the flag on and device B turns it off, both offline, and both sync
- **THEN** every device ends with the value written with the greater timestamp

### Requirement: New habit and Make it a habit
While Habits is on, **New habit** on the Habits screen and in the command palette, and **Make it a habit** in a task's menu and its page, and **Edit** on a habit's page SHALL open one form in a side sheet with the title, how often (Every day, Specific days of the week, times per week, times per month, Every few days with a number of days from 1 to 365, or any rule typed as in the repeat editor), the tiny version, the routine trigger, the part of the day and the colour, and create or change the task in one batch of operations with one Undo. The primary action SHALL stay in the sheet's footer. For a daily habit the form SHALL offer an optional daily target with its unit; an amount step SHALL appear on its own row only once a target is entered. The part of the day SHALL be chosen from four labelled tiles (Morning, Afternoon, Evening, Any time). The Tiny version and Routine trigger labels SHALL each have a "?" control that shows a one-line explanation in a tooltip on hover and on keyboard focus. The form SHALL show no other task field and SHALL offer no example text to tap; its fields SHALL carry placeholders only. A new habit SHALL have no project unless one is chosen. **Make it a habit** on a task with a calendar rule SHALL keep that rule; on a task without one it SHALL propose `every day`; a task with a rule and no due date SHALL get its first date from the rule; on a task with a completion-relative rule it SHALL keep that rule, with Every few days chosen when it counts days; an avoidance habit SHALL ask for a calendar rule first. Everything SHALL work offline and converge as ordinary field operations.

#### Scenario: Create in one step
- **WHEN** the user chooses New habit, types "Read", picks Every day, the tiny version "One page", the routine trigger "After dinner" and This Evening, and confirms
- **THEN** one task "Read" with `every day`, `habit` true, that tiny version, anchor and part of the day exists, and it is listed under This Evening

#### Scenario: From a one-off task
- **WHEN** the user chooses Make it a habit on "Stretch", which has no rule
- **THEN** the form proposes Every day, and confirming sets the rule and the flag in one Undo

#### Scenario: What tiny means
- **WHEN** the user focuses the "?" after Minimum on hard days (tiny version)
- **THEN** a tooltip reads "A 2-minute fallback that still counts and keeps your streak alive when energy is low."

#### Scenario: Daily target step appears with a target
- **WHEN** the user leaves the daily target empty
- **THEN** no step field is shown, and once the user enters a target such as 8 glasses, the step field appears on its own row, labelled "Each check-in adds", with no second input beside the unit

#### Scenario: From a completion-relative task
- **WHEN** the user chooses Make it a habit on "Water the plants" with `every 3 days after completion`
- **THEN** the form shows Every few days with 3 days, and confirming makes it a habit with that rule

#### Scenario: Every few days
- **WHEN** the user creates "Stretch" with Every few days and 2
- **THEN** the habit's rule is `every 2 days after completion` and its page reads "Every 2 days after the last time"
</contents>

## ADDED Requirements

### Requirement: A habit counted from its last check-in
A build habit whose rule is counted from completion (`every N days after completion`, or weeks or months) SHALL be measured from its records, not from the calendar. Each done, tiny, partial or skipped record SHALL count the rule's days from its date; that date SHALL be a day the habit was due, missed when the next record came later and pending when it is the current occurrence. Every other day from the habit's first record (or today, if earlier) up to today SHALL be a rest day, never missed, and SHALL be settable like a past day. Today SHALL be pending once the current occurrence is today or earlier, and a rest day before that; either way a check-in SHALL be possible. A check-in, a skip, or completing the task from anywhere (lists, the panel, keys, the REST API, MCP tools, routines) SHALL write the record of today, not of the due date, and move the series to the rule's days after today; a second check-in on a kept day SHALL change nothing. Setting, clearing or logging any day up to today SHALL write or clear that day's record and move the series to the rule's days after the latest done, tiny or skipped day, or to today when none is left; taking back today's check-in SHALL be clearing today. The overdue check-in of calendar habits SHALL NOT apply. Streaks, kept and strength SHALL count the days it was due as its scheduled days, with the strength's frequency of the interval, on devices and server alike (shared vectors). An avoidance habit SHALL NOT take such a rule. Habits with a calendar rule SHALL behave as before. Everything SHALL work offline and converge as ordinary field operations.

#### Scenario: Early
- **WHEN** "Stretch" (`every 2 days after completion`) was kept on Monday and the person checks it in on Tuesday
- **THEN** Tuesday is done, Wednesday holds no record, and Stretch is due on Thursday

#### Scenario: Late
- **WHEN** Stretch was kept on 8 October, was due on the 10th, and the person checks it in on the 14th
- **THEN** the 14th is done, the 10th reads missed, the 9th and the 11th to the 13th rest, and Stretch is due on the 16th

#### Scenario: A forgotten day
- **WHEN** Stretch was kept on the 1st, is due on the 3rd, and on the 4th the person sets the 3rd to Done in the thread
- **THEN** the 3rd is done and Stretch is due on the 5th, not overdue

#### Scenario: Through the API
- **WHEN** an assistant completes Stretch, due on the 10th, with complete_tasks on the 14th
- **THEN** the record is the 14th's and Stretch is due on the 16th, the same as a check-in on a device

#### Scenario: Calendar habits unchanged
- **WHEN** a habit with `every 2 days` is checked in on a day its calendar did not plan
- **THEN** it behaves as before: the next planned occurrence is kept early
