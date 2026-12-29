# project-timeline Specification

## Purpose
A per-project timeline that draws each open task as a bar between its start, due date and deadline, shows dependencies between tasks, and lets the user move those dates by drag and keyboard, offline and converging per field.

## Requirements

### Requirement: Timeline layout of a project
Every project SHALL offer a timeline layout beside list and board: one row per open task in list order, grouped under its sections with subtasks indented, a horizontal axis of days or weeks with a today line, sticky row labels, horizontal scrolling and `[`, `]` and `t` to move the visible range. With a mouse from 768 px, rows SHALL have the list's comfortable height with titles at body size; narrower screens and touch screens follow "Timeline on narrow screens". Section and "Unscheduled" headings SHALL be drawn as the list's group bars (sentence case, the name and the number of rows). The today line SHALL use the accent colour, and the axis SHALL mark today above it by drawing the label of the column today is in on the accent, so the mark covers no other label. A day column SHALL be labelled with its day number, the first day of a month with the month's short name instead, and a week column with its date range; a label SHALL stay on one line inside its column. It SHALL render from local data, work offline, and update live as local or synced changes arrive.

#### Scenario: Open the timeline offline
- **WHEN** the device is offline and the user switches a project to its timeline
- **THEN** every open task of the project is listed in list order with its bar, and completing one on this device removes its row at once

#### Scenario: Remote change updates a bar
- **WHEN** another device moves a task's deadline and this device syncs
- **THEN** the bar's end moves without a reload

#### Scenario: Zoom
- **WHEN** the user switches the axis from days to weeks
- **THEN** each column is a week starting on the user's first day of the week, labelled with its range such as "20–26 Oct", and bars keep their dates

#### Scenario: Today mark
- **WHEN** the timeline shows days around the 26th, which is today
- **THEN** an accent line runs down today's column, the axis shows "26" on the accent above it, and "25" and "27" beside it are not covered

#### Scenario: First day of a month
- **WHEN** the day axis shows the 30th of November and the days after it
- **THEN** the column after "30" reads "Dec" on one line, the next reads "2", and nothing of a label is drawn over the first row

#### Scenario: Sections as group bars
- **WHEN** a project's timeline has a "Kitchen" section with 4 dated tasks
- **THEN** the rows sit under a group bar reading "Kitchen" and "4", in sentence case

### Requirement: Bars from start, due and deadline
A task's bar SHALL span from the earliest to the latest of its start date, due date (in the viewer's zone) and deadline; a single date is a one-day bar. A bar SHALL be drawn as a soft fill of the project's palette hue with a 3 px solid hue edge on its leading side, and the part of a bar before today SHALL be dimmed to the faint tone. A bar at least 96 px wide SHALL show the task's title inside it in the strong text tone; a shorter bar SHALL be followed by its length in days. The due day SHALL be marked inside the bar when it is not one of its ends, and the deadline SHALL be marked by a diamond at its day in the warning tone, followed by "Deadline" and its date when the bar has no other label after it. A task with none of the three, or a `someday` start, SHALL be listed in an "Unscheduled" group at the end with no bar. A task SHALL be late when its deadline or its due day lies before today; a late bar SHALL use the overdue tone for its fill, edge and diamond, taking precedence over the hue, and SHALL be followed by "n days late", counted from the deadline when it has passed and from the due day otherwise. The note after a bar (its length, "n days late" or the deadline) SHALL start just after the bar unless it would cross the today line, in which case it SHALL start just past the line; and when it would run past the end of the axis it SHALL end just before the bar instead, so a note never covers the today line or leaves the axis.

#### Scenario: All three dates
- **WHEN** a task starts on the 3rd, is due on the 10th and has a deadline on the 14th
- **THEN** its bar runs from the 3rd to the 14th with a due marker on the 10th and a deadline diamond on the 14th

#### Scenario: Due date only
- **WHEN** a task has only a due date
- **THEN** its bar covers that day and is followed by "1 day"

#### Scenario: Someday
- **WHEN** a task's start is `someday`
- **THEN** it is listed under "Unscheduled" without a bar, whatever its other dates

#### Scenario: Bar in the project hue
- **WHEN** the project is violet and a task's bar runs from the 12th to the 16th with today the 14th
- **THEN** the bar has the violet soft fill and edge, the 12th and 13th part is dimmed, and the 14th to the 16th is not

#### Scenario: Title inside a long bar
- **WHEN** a task "Remove the old splashback" has a bar of 7 days on the day axis
- **THEN** the title is written inside the bar, truncated to fit

#### Scenario: Past deadline wins over the hue
- **WHEN** a violet project's task has a deadline of the 9th and today is the 14th
- **THEN** the bar's fill, edge and diamond use the overdue tone instead of violet, and the bar is followed by "5 days late"

#### Scenario: Overdue due day
- **WHEN** a task with no deadline was due on the 12th and today is the 14th
- **THEN** its bar uses the overdue tone and is followed by "2 days late"

#### Scenario: A past start is not late
- **WHEN** a task's only date is a start on the 10th and today is the 14th
- **THEN** its bar is dimmed and not drawn as late

#### Scenario: Late note clear of the today line
- **WHEN** a task was due yesterday on the day axis, so "1 day late" after its bar would cross the today line
- **THEN** the note starts just past the today line

#### Scenario: Note at the end of the axis
- **WHEN** a one-day bar sits on the axis's last day
- **THEN** its "1 day" note is drawn before the bar, ending just before it

### Requirement: Dependencies on the timeline
For every open task in the project that is blocked by another open task of the project, the timeline SHALL draw an arrow from the blocker's bar end to the dependent's bar start, and SHALL dim the blocked row as lists do. Blockers outside the project, completed or deleted SHALL not be drawn. Moving a blocker SHALL never move its dependents.

#### Scenario: Arrow between two bars
- **WHEN** "Book flights" is blocked by "Confirm dates" and both have dates
- **THEN** an arrow runs from the end of "Confirm dates" to the start of "Book flights", and "Book flights" is dimmed

#### Scenario: Blocker completed
- **WHEN** "Confirm dates" is completed on another device and this device syncs
- **THEN** the arrow disappears and "Book flights" is no longer dimmed, with nothing written for it

### Requirement: Reschedule from the timeline
Dragging a bar SHALL shift every date the task has (start, due date keeping its time and zone, deadline) by the dragged number of days, one operation per field in one batch; dragging the left edge SHALL set the start and the right edge the deadline, creating the field when absent. Dragging an unscheduled row onto the axis SHALL set its due date. Each write SHALL apply locally first, queue offline and converge per field by last-writer-wins. Viewers of a shared project SHALL not be able to drag.

#### Scenario: Shift a bar
- **WHEN** a task starting on the 3rd and due on the 10th at 09:00 is dragged two days to the right
- **THEN** it starts on the 5th and is due on the 12th at 09:00, and both changes reach other devices after sync

#### Scenario: Create a deadline by resizing
- **WHEN** the user drags the right edge of a one-day bar of a task due on the 10th to the 14th
- **THEN** the task keeps its due date and gains the deadline of the 14th

#### Scenario: Concurrent edits of different dates
- **WHEN** device A shifts a bar by two days while device B sets its deadline, both offline, and both sync
- **THEN** the start and due date come from A and the deadline from the write with the greater timestamp, because each is its own field

### Requirement: Keyboard on the timeline
`j` and `k` SHALL select rows, Enter SHALL open the selected task, Left and Right SHALL shift the selected task's dates by one day, Shift+Left and Shift+Right SHALL move its deadline (creating it from the due date when absent), and the day/week zoom SHALL be reachable by Tab in the project's display options. No rescheduling SHALL require a pointer; the start is also editable from the detail panel.

#### Scenario: Shift with arrows offline
- **WHEN** the device is offline, a task due on the 10th is selected and the user presses Right three times
- **THEN** the task is due on the 13th at once and the change is uploaded on the next sync

#### Scenario: Deadline from the keyboard
- **WHEN** a task due on the 10th with no deadline is selected and the user presses Shift+Right
- **THEN** the task gains the deadline of the 11th and the bar extends

#### Scenario: Zoom from the display options
- **WHEN** the user opens the display options of a project in the timeline layout and chooses Weeks
- **THEN** the axis shows weeks, the choice is kept on this device, and nothing is written to the op log

### Requirement: Timeline on narrow screens
Below 768 px a task's row SHALL be its name on one line across the width of the grid with its bar under it, instead of a name column beside the grid: the name SHALL stay at the grid's left edge while the axis scrolls horizontally, and the grid SHALL have the timeline's whole width. The bar SHALL NOT repeat the name there. Such a row SHALL be at least 44 px tall, the whole row SHALL be the control that carries the task's name, and no two names SHALL share a touch area. From 768 px the names stay beside the grid, and on a touch screen a row there SHALL be at least 44 px tall.

On a touch screen a tap on a task's name or on its bar SHALL open the task; with a mouse a click on either selects the row and a double click opens it, at every width. Bars SHALL remain draggable by touch — a press and hold arms the drag with held feedback and the movement after it drags, where a movement before the hold is a scroll — and a hold released without a movement, or a drag, SHALL NOT open the task. Group bars, the today line and its mark, dependency arrows and the notes after bars SHALL be drawn as at wider widths, the arrows between the bars. The page SHALL not scroll horizontally as a whole.

No sentence about dragging or keys SHALL be printed between the toolbar and the grid on any device; dragging and the keys are in Help and the cheat sheet. A viewer who cannot change dates SHALL still read "You can view this project but not change dates." in the toolbar.

The layout is drawn from local data and writes nothing, so it is the same offline; opening a task and dragging a bar behave as "Reschedule from the timeline" states.

#### Scenario: Phone layout
- **WHEN** the timeline is opened at 360 px width with a task named "Kitchen cabinets and the counter top"
- **THEN** the whole name is on one line above the task's bar, it stays in view while the axis scrolls, about ten days of the axis are visible, and the layout check reports no horizontal overflow

#### Scenario: Rows fit a finger
- **WHEN** the timeline is opened on a phone with five unscheduled tasks in a row
- **THEN** each row is at least 44 px tall and no two names' touch areas overlap

#### Scenario: Tap a name
- **WHEN** a user on a phone taps a task's name on the timeline
- **THEN** the task opens

#### Scenario: Tap a bar
- **WHEN** a user on a phone taps a task's bar on the timeline
- **THEN** the task opens, as it does from its name, and none of its dates change

#### Scenario: Click a bar with a mouse
- **WHEN** a user with a mouse clicks a task's bar
- **THEN** its row is selected and the task does not open until a double click or Enter

#### Scenario: Press, hold, then move drags a bar
- **WHEN** a user on a touch screen presses a bar, holds still past the hold interval and then moves
- **THEN** the bar drags with its usual feedback and the task does not open on release, and a movement before the hold elapsed only scrolled the view

#### Scenario: Touch screen from 768 px
- **WHEN** the timeline is opened on a 768 px wide touch screen
- **THEN** the names stay in their column beside the grid and each row is 44 px tall

#### Scenario: Hint without keys on a phone
- **WHEN** an editor opens the timeline on a phone or a computer
- **THEN** the toolbar holds the zoom and the range controls and no sentence about dragging bars or arrow keys

#### Scenario: Unchanged with a mouse
- **WHEN** the timeline is opened at 1280 px with a mouse
- **THEN** rows are 36 px with the names in a column beside the grid, and a click on a name selects its row

### Requirement: The range has visible controls
The timeline SHALL offer three buttons on the grid's top edge, over the corner where the task names' column meets the axis, named Earlier, Today and Later: Earlier and Later move the range by the step the keys `[` and `]` move it (one week in Days, four in Weeks), and Today returns it to today. They SHALL be there on every device, so a device without a keyboard can move the range, and SHALL take no row of their own above the grid. The keys stay. Moving the range changes what is shown and writes nothing.

#### Scenario: Move the range on a phone
- **WHEN** a person taps Later in Days
- **THEN** the timeline starts one week later

#### Scenario: Back to today
- **WHEN** the range was moved and a person taps Today
- **THEN** the timeline shows today's range again

#### Scenario: Nothing between the quick add and the grid
- **WHEN** a project in the timeline layout is opened at 1280 px
- **THEN** the grid starts right under the quick add, with Earlier, Today and Later on its top edge and no zoom, hint or range row above it

### Requirement: Add a task from a section heading
On a project's timeline, each section's heading, and the "No section" heading, SHALL offer the list's "+" ("Add a task to {section}") to a user who may add tasks to the project, and SHALL NOT offer it to a viewer. From 768 px it SHALL open the same quick add as the list's section add, under the heading and pre-set to that section; below 768 px it SHALL open the shared add sheet with that section, as the list does. A task added there SHALL be created in that section exactly as from the list's section add, offline first and through the same ops, with any date, deadline or reminder read from the quick add's text as anywhere else, and SHALL appear on the timeline at once: as a bar when it has dates, under Unscheduled when it has none. Enter SHALL keep the quick add open for the next task and Escape SHALL close it. While it is open, the dependency arrows SHALL be hidden.

#### Scenario: Add to a section while planning
- **WHEN** the user clicks "+" on the "Flights" heading of the "Trip" timeline, types "Check in tomorrow" and presses Enter
- **THEN** "Check in" is created in "Flights" with tomorrow's date and its bar appears on the timeline

#### Scenario: On a phone
- **WHEN** the user taps "+" on the "Doing" heading of the timeline on a 390 px screen
- **THEN** the add sheet opens naming "Doing", and a task added there is in that section

#### Scenario: Viewer
- **WHEN** a viewer opens a shared project's timeline
- **THEN** its section headings show no "+"

### Requirement: A bar's ends by touch
A touch press on a bar SHALL drag the task's start when it lands within 24 px of the bar's left end and its deadline when it lands within 24 px of its right end, and SHALL move the whole bar from anywhere between. Each end's zone SHALL be at most a third of the bar's width, so the middle third of a bar shorter than 72 px still moves it. An end of a bar that runs past the axis SHALL have no zone. The pointer type of the press SHALL decide, not the device: a mouse or a pen SHALL keep the 6 px handles at the ends. The bar SHALL be drawn the same for every pointer. A viewer of a shared project SHALL not be able to drag by touch either.

A drag by touch SHALL write what the same drag with a mouse writes, as "Reschedule from the timeline" states: the start or the deadline as one field operation, or every date the task has in one batch, applied locally first, queued while offline and converging per field by last-writer-wins.

#### Scenario: A finger drags the deadline
- **WHEN** a user on a touch screen presses a five-day bar 12 px inside its right end, holds past the hold interval and drags two days to the right
- **THEN** the task's deadline is two days later and its start and due date are unchanged

#### Scenario: A finger drags the start
- **WHEN** a user on a touch screen presses a five-day bar 12 px inside its left end, holds and drags one day to the left
- **THEN** the task's start is one day earlier and its due date and deadline are unchanged

#### Scenario: The middle of a short bar moves it
- **WHEN** a user on a touch screen presses the middle of a one-day bar, 32 px wide, holds and drags one day to the right
- **THEN** every date of the task is one day later, and a press in its last 10 px sets the deadline instead

#### Scenario: A mouse keeps the handles
- **WHEN** a user with a mouse presses a five-day bar 12 px inside its right end and drags two days to the right
- **THEN** every date of the task moves two days, and only a press on the 6 px handle at the end changes the deadline

#### Scenario: Deadline by touch offline
- **WHEN** the device is offline and a user drags the right end of a bar by touch to the 14th
- **THEN** the bar ends on the 14th at once, the deadline's operation is queued and uploaded on the next sync, and a deadline another device wrote meanwhile converges with it by the greater timestamp

### Requirement: The grid scrolls under a dragged bar
While a bar, one of its ends or an unscheduled row is being dragged and the pointer rests near the left or right edge of the timeline's grid, the grid SHALL scroll that way, faster the nearer the pointer is to the edge, until the pointer leaves the edge, the axis ends or the drag ends; the left edge SHALL be the edge of the scrolling days, after the names column where there is one. The day under the pointer SHALL stay marked as the drop target while the grid moves, and the drop SHALL land on the day under the pointer on release, counting the days that scrolled past. It SHALL apply to touch, mouse and pen. The grid SHALL end at the last day of the axis at every width: it SHALL NOT scroll into an empty strip after it. A swipe that is not a drag SHALL scroll the grid as before. Scrolling writes nothing; the drop writes as "Reschedule from the timeline" states, offline included, and converges per field.

#### Scenario: A bar reaches a day off screen
- **WHEN** a user holds a bar and rests it at the grid's right edge
- **THEN** the grid scrolls to later days under the bar, and releasing it moves the task's dates to the day then under the pointer

#### Scenario: Back toward earlier days
- **WHEN** a user drags a bar's left end to the grid's left edge and rests there
- **THEN** the grid scrolls to earlier days until the user moves away or the axis ends, and the start is set to the day under the pointer on release

#### Scenario: The end of the axis
- **WHEN** the timeline of a project with sections is scrolled as far as it goes on a phone, by a swipe or under a dragged bar
- **THEN** the last day of the axis is at the grid's right edge, with no empty strip after it

#### Scenario: Away from the edges
- **WHEN** a bar is dragged across the middle of the grid
- **THEN** the grid does not scroll

#### Scenario: A swipe still scrolls
- **WHEN** a user on a touch screen swipes sideways on the grid, on a bar or beside it, without holding first
- **THEN** the grid scrolls with the finger and no date changes
