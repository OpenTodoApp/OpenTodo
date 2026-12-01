# planner-view Specification

## Purpose
The calendar's Plan mode: the next days as columns of dated tasks without a time axis, a capacity bar per day that counts estimates, subscribed calendar events and the projected occurrences of recurring tasks, and rescheduling across days by drag and keyboard, offline and converging like every due edit.

## Requirements

### Requirement: Plan mode
The client SHALL provide a Plan mode of the Calendar destination, reachable by `g` then `Shift+C`, from the sidebar's Calendar item when it was the last mode used on the device, and from the Day | Week | Month | Quarter | Plan | Year switch, showing a span of consecutive days as columns starting on the anchor day (today by default, or the day carried in the address). The view SHALL render from local data and work offline. The span SHALL be one of the presets 3, 7, 14 or 21 days, 14 by default, or a custom whole number of days from 2 to 90 chosen in the page's menu; the choice SHALL be per device and never synced. A stored span that is missing, not a whole number, or outside 2 to 90 SHALL fall back to 14.

#### Scenario: Open the plan offline
- **WHEN** the device is offline and the user presses `g` then `Shift+C`
- **THEN** fourteen columns from today render, each with its open dated tasks, and the sidebar's Calendar item opens the Plan from then on

#### Scenario: Span kept on this device
- **WHEN** the user chooses "21 days" from the page's menu and reloads
- **THEN** twenty-one columns are shown, and another device signed into the same account still shows its own span

#### Scenario: Three-day span
- **WHEN** the user chooses "3 days" from the page's menu
- **THEN** three columns from the anchor are shown, the title reads "Next 3 days" when the anchor is today, and the choice is kept on this device after a reload

#### Scenario: Custom span
- **WHEN** the user chooses "Custom…", enters 10 and saves
- **THEN** ten columns are shown, the title reads "Next 10 days", the "Custom…" item is checked and shows 10, and a reload on this device still shows ten columns

#### Scenario: Custom span bounds
- **WHEN** the user enters 0, 1, 91, 10.5 or an empty value in the custom dialog
- **THEN** the value is refused with a message, the span is unchanged, and nothing is written to the meta row

#### Scenario: An older or invalid stored row
- **WHEN** `calendar.grid` holds `planDays: 21`, `planDays: 7`, `planDays: "21"`, `planDays: 91` or no `planDays` at all
- **THEN** the Plan shows 21, 7, 14, 14 and 14 columns respectively, and the other grid preferences in the row are preserved

#### Scenario: Range switch keeps the date
- **WHEN** the user is on the Plan with the 5th of next month focused and chooses Day
- **THEN** the Day view of the 5th opens, and choosing Plan from the Week of the 18th opens a span starting on the 18th

#### Scenario: Converges without a synced preference
- **WHEN** two devices with different spans receive the same task edits while offline and later sync
- **THEN** both show the same tasks in their own number of columns; no span value is written to the op log or converges

### Requirement: Column contents
Each column SHALL list the open tasks due that day in the viewer's zone with the same selection as Day, Week and Month (deleted and archived-project tasks left out, completed tasks included only when the Calendar's Show completed tasks choice is on), timed tasks first in time order, then the others by priority and position. Each row SHALL show its time when it has one, its title, its estimate and its priority. Completed titles SHALL be struck through and announce their completed status, in both the columns and the phone agenda; completed rows SHALL be selectable and openable but SHALL NOT be rescheduled or completed again from the calendar. Columns SHALL NOT be manually ordered. The selection SHALL work offline; identical task rows and the same visibility choice SHALL produce identical columns after sync.

#### Scenario: Zoned due on the viewer's day
- **WHEN** a task is due `02:00 Asia/Tokyo` on the 12th and the user views the Plan from Berlin
- **THEN** the task appears in the column of the 11th with its Berlin time

#### Scenario: Order within a column
- **WHEN** a day holds a task at 14:00, a task at 09:00, a priority 1 task without a time and a priority 4 task without a time
- **THEN** the column lists 09:00, 14:00, the priority 1 task, then the priority 4 task

#### Scenario: Not reordered by hand
- **WHEN** the user tries to drag a row above another in the same column or presses Alt+Up on it
- **THEN** nothing moves and no operation is queued

### Requirement: Column layout
From 640 px the columns SHALL be laid out seven per row with no horizontal scrolling, today first, each row of columns as tall as its longest column, and the page scrolling only in the content column.

#### Scenario: Fourteen days on a desktop
- **WHEN** the Plan is opened at 1280 px with the 14-day span
- **THEN** two rows of seven columns are shown, today first, with no horizontal scrollbar

#### Scenario: Three weeks
- **WHEN** the span is 21 days
- **THEN** three rows of seven columns are shown and the content column scrolls vertically when they do not fit

### Requirement: Capacity bar per day
Each column header SHALL show the day's date and its planned total against the device's day length on one line, with a capacity bar under them, summing three sources: the estimates of the day's open tasks, the minutes of the day's busy subscribed calendar events, and the estimates of projected occurrences of recurring tasks. Tasks and projections without an estimate SHALL count as zero and be reported. The `/ <day length>` part MAY be left out where the column is too narrow for it. A day with nothing estimated SHALL show its empty bar and no total. The bar's track SHALL be the day length, its end marked by a quiet tick. Each of the bar's segments SHALL be drawn like the rows it counts, so the three are told apart without hue: tasks a solid fill, calendar events the neutral hatch of an event row, repeating occurrences a lighter fill. When the sum exceeds the day length the bar SHALL rescale to the sum, move the tick in the danger tone to where the day length ends, and show the total in the danger tone. Hovering the bar or the total SHALL show a legend with one line per segment beside its swatch, then the unestimated count and the tasks hidden by the filter ("Nothing estimated against a 8h day" when there is no segment). Resting the keyboard on a day for a moment SHALL show the same legend above the day, as the day's description; Escape SHALL then close only the legend. This calculation SHALL run on local data offline and SHALL reflect converged task rows after sync.

#### Scenario: Three sources on one day
- **WHEN** a day has open tasks estimated at 2 h 50, a 10:00 to 11:30 meeting from a subscribed calendar, a projected weekly task estimated at 45 minutes and five unestimated tasks, with an 8-hour day length
- **THEN** the header reads `5h 5m / 8h` beside the date, the bar has a solid, a hatched and a lighter segment, and its legend reads "2h 50m of tasks", "1h 30m in calendar events", "45m repeating" and "5 tasks without estimate", each segment line with its swatch

#### Scenario: Over capacity
- **WHEN** a day's three sources total 9 hours with an 8-hour day length
- **THEN** the header shows `9h / 8h` in the danger tone, the bar is full with the danger tick at eight ninths of its length, the legend starts with "Over capacity.", and the state is announced to assistive technology

#### Scenario: An empty day
- **WHEN** a day in the span has nothing estimated
- **THEN** its column shows the date and an empty bar, and no `0m / 8h`

#### Scenario: The legend by keyboard
- **WHEN** the user moves to a day using the arrow keys and stays there for about 400 ms
- **THEN** that day's legend opens above the day and is the focused day's description, and it closes when focus leaves the day; moving on before then opens none

#### Scenario: Escape closes the legend first
- **WHEN** a task is selected, the legend of the focused day is open and the user presses Escape twice
- **THEN** the first press closes only the legend and the second clears the selection

#### Scenario: Completing a task
- **WHEN** a task listed in a column is completed
- **THEN** the day's total decreases by its estimate; its row leaves the column when Show completed tasks is off, or stays with a struck-through title when it is on

#### Scenario: Completed work does not add future work
- **WHEN** Show completed tasks is on and the span contains a completed recurring occurrence
- **THEN** its stored row is visible, but contributes neither estimated nor unestimated remaining work and does not produce recurring projections

### Requirement: Event minutes in the capacity
The event minutes of a day SHALL be the minutes inside that day, in the viewer's zone, of the busy timed occurrences of enabled subscribed calendars shown on this device, with overlapping events counted once; all-day and free events SHALL NOT count. A day without shown events SHALL count zero event minutes.

#### Scenario: Overlapping meetings
- **WHEN** two busy events run 10:00 to 11:00 and 10:30 to 11:30 on the same day
- **THEN** the day counts 1h 30m for events, not 2h

#### Scenario: Event across midnight
- **WHEN** a busy event runs from 22:00 to 02:00 the next day
- **THEN** the first day counts 2h and the next day counts 2h

#### Scenario: Calendars hidden or unavailable
- **WHEN** the user hides calendars on this device, or the day lies outside the device's event cache while offline
- **THEN** no event minutes are counted for it, and offline the header's status says calendars are unavailable for those days

### Requirement: Projected occurrences of recurring tasks
For every open task with a recurrence rule, the occurrences that would follow its current one within the shown span SHALL be computed on the device from the rule, the current due date and the series' occurrence records, and drawn in their columns as dimmed rows with the task's title, time and estimate and a "projected" marker. The series itself SHALL remain one ordinary row on its current date. A rule's end condition SHALL stop the projection, counting done and open records (OpenSpec `recurring-tasks`, "End conditions"). No projection SHALL be drawn on an exception date of the series; an open record SHALL be listed as an ordinary task row on its own date.

#### Scenario: Weekly report
- **WHEN** today is Monday the 12th, a task "Weekly report" with `every monday` and a 45-minute estimate is due today, and the span is 21 days
- **THEN** the 12th shows the task as an ordinary row and the 19th and 26th show it dimmed as projected, each counting 45 minutes in its column's total

#### Scenario: Projection follows the series
- **WHEN** the user drags the "Weekly report" row from the 12th to the 13th
- **THEN** the series is due the 13th, and the projections move to the following Mondays computed from the new due date, with no other operation written

#### Scenario: End condition
- **WHEN** a task with `every day for 3 times` has two completed occurrences and is due today
- **THEN** no projection is drawn after today

#### Scenario: Completion-relative rule
- **WHEN** a task with `every 3 days after completion` is due the 14th
- **THEN** projections are drawn on the 17th and 20th, as if each occurrence were completed on its day

#### Scenario: Catch-up series
- **WHEN** a task with `every day` is due five days ago
- **THEN** the series is not listed in any column (its date is before the span) and projections are drawn from tomorrow on, as the next occurrence after today

#### Scenario: Skipped and moved occurrences
- **WHEN** "Weekly report" is due the 12th, the occurrence of the 19th was skipped and the occurrence of the 26th was moved to the 27th
- **THEN** the 19th and 26th show no projection, and the 27th lists the moved occurrence as an ordinary task row

### Requirement: Projections are derived and read-only
Projected occurrences SHALL be written nowhere: no operation, no local row, no synced cache. Because they are a function of the synced series row, its records and the shared rule calculator, every device SHALL draw the same projections; there is nothing to converge. Acting on a projection (dragging it to another column, or completing, skipping or moving it from its menu) SHALL write that occurrence's record as OpenSpec `recurring-tasks` "Act on one occurrence" describes, after which the date is an exception and shows the record, if open, instead of a projection. For a viewer of the shared project and for a completion-relative series, projections SHALL NOT be draggable, movable, completable or drop targets. Projections SHALL NOT be selectable with `j` and `k` and SHALL be marked for assistive technology as projected.

#### Scenario: Projection is read-only
- **WHEN** a viewer of the shared project drags on a projected row, or the user selects rows with `j` and `k`
- **THEN** nothing is written, the drag does not start, and `j` and `k` skip the projected rows

#### Scenario: Same projections on two devices
- **WHEN** two devices hold the same operations for a series with `every 2 weeks`
- **THEN** both show the projection on the same days of the span, offline or online

#### Scenario: Nothing in the operation log
- **WHEN** the Plan has been open with projections drawn, nobody acted on them, and the device syncs
- **THEN** no operation about the projected dates is uploaded

#### Scenario: Drag one occurrence to another day
- **WHEN** an editor drags the projected "Weekly report" of the 19th onto the 20th
- **THEN** the 20th lists an open "Weekly report" occurrence as a task row, the 19th shows nothing, the series stays due the 12th, and the 26th still shows its projection

### Requirement: Calendar events in the plan
Each column SHALL list the day's occurrences of enabled subscribed calendars, when calendars are shown on this device, as read-only rows in their calendar's colour, timed ones with their time and duration above the tasks and all-day ones as a chip under the header, read from the device's event cache so they show offline as of the last refresh. Event rows SHALL NOT be draggable, movable, selectable or drop targets, and SHALL be reachable with the keyboard for reading.

#### Scenario: Meeting listed with the tasks
- **WHEN** a "Team sync" event runs 10:00 to 11:00 on a day with two tasks
- **THEN** the column shows "Team sync, 10:00, 1h" in its calendar's colour above the two task rows and counts the hour in the capacity bar

#### Scenario: Read with the keyboard
- **WHEN** the user tabs onto an event row and presses Enter
- **THEN** a read-only popover shows the summary, time, location and calendar name, and Escape closes it

#### Scenario: Open offline
- **WHEN** the device is offline and the user opens the Plan
- **THEN** the events fetched last time are listed and the header says "Calendars as of <time>"

### Requirement: Reschedule from the plan
Dragging a task row onto another column SHALL set its due date to that day and keep its time and zone; with a row selected, Left and Right SHALL move it one day and Up and Down seven days, following it to a new span when it leaves the shown one. Each move SHALL be one ordinary due edit: applied locally first, queued offline, converging by last-writer-wins. Tasks the user may not edit SHALL be shown but SHALL NOT be draggable or movable.

#### Scenario: Drag keeps the time
- **WHEN** the user drags a task due Tuesday 14:30 onto the column of the following Thursday
- **THEN** the task is due that Thursday at 14:30 immediately and the Thursday column shows it

#### Scenario: Move a week offline
- **WHEN** the device is offline, a row is selected and the user presses Down
- **THEN** the task moves to the same weekday of the next week at once and the single due operation is uploaded on the next sync

#### Scenario: Two devices move the same task
- **WHEN** device A moves a task to the 20th and device B to the 24th, both offline, and both sync
- **THEN** every device shows the task on the date written with the greater timestamp

#### Scenario: Viewer of a shared project
- **WHEN** the user is a viewer of the shared project a task belongs to
- **THEN** the task is shown without a drag handle and the arrows do not move it

#### Scenario: Moved past the span
- **WHEN** the last column is the 25th, a task on the 25th is selected and the user presses Right
- **THEN** the task is due the 26th and the span moves so that the 26th is shown with the task still selected

### Requirement: Keyboard in the plan
The columns SHALL be a keyboard grid: with no row selected, arrows move the focused day; `j` and `k` select the next and previous task row in column order, skipping event and projected rows; Enter opens the selected task; `c` completes it; `q` quick-adds a task due on the focused day; Escape clears the selection; `[`, `]` and `t` move the span one week back, one week forward and back to today. No action SHALL require a pointer.

#### Scenario: Add on a day
- **WHEN** the user focuses the column of the 15th with the arrows and presses `q`, types "Dentist" and presses Enter
- **THEN** a task "Dentist" due on the 15th appears in that column with no network round trip

#### Scenario: Select and open
- **WHEN** the user presses `j` twice and Enter
- **THEN** the second task row in column order opens in the detail panel

#### Scenario: Week back
- **WHEN** the span starts today and the user presses `[`
- **THEN** the span starts seven days ago and `t` brings it back to today

### Requirement: Plan on narrow screens
Below 640 px the Plan SHALL list the days vertically, each with its header, capacity bar, event rows, task rows and projected rows, with the same selection, actions and detail panel as the columns and no horizontal overflow.

#### Scenario: Plan on a phone
- **WHEN** the user opens the Plan on a 390 px screen
- **THEN** the days are listed vertically with their capacity bars and rows, projected rows dimmed, and no columns are rendered

#### Scenario: Open a task from the agenda
- **WHEN** the user taps a task row twice on the phone
- **THEN** the detail panel opens as a sheet, where the due date can be changed

### Requirement: Choosing a custom Plan span
The Plan's overflow menu SHALL list the four presets in ascending order and a `Custom…` item after them. `Custom…` SHALL open one labelled numeric field with Save and Cancel, SHALL show the current custom length when one is in use, and SHALL save through the same per-device grid-preferences write as a preset. The dialog SHALL be fully usable with the keyboard and SHALL NOT change the span until Save is chosen with a valid value.

#### Scenario: Keyboard entry
- **WHEN** the user opens the overflow menu, chooses `Custom…` with the keyboard, types 30 and presses Enter
- **THEN** thirty columns are shown and the dialog closes with focus returned to the page

#### Scenario: Cancel
- **WHEN** the user types 5 in the custom dialog and chooses Cancel
- **THEN** the dialog closes and the span remains what it was

#### Scenario: A preset clears the custom mark
- **WHEN** the span is a custom 10 and the user chooses "7 days"
- **THEN** `Custom…` is no longer checked and seven columns are shown
