# month-view Specification

## Purpose
A month grid of due dates: which open tasks appear on which day, how a crowded day is shown, and how tasks are rescheduled from the grid by drag and keyboard, offline and converging like every due edit.

## Requirements

### Requirement: Month grid
The client SHALL provide a Month view, reachable by `g m`, from the sidebar and from the Day | Week | Month | Plan | Year switch, showing the weeks of the anchor month starting on the user's first day of the week, with days outside the month dimmed and today marked. The view SHALL show 1, 2, 3 or 6 consecutive months starting with the anchor month, 1 by default, chosen from the page's menu per device and never synced; with more than one month, the months SHALL be stacked one below the other, each headed by its name, the page title SHALL name the range, and days outside each month SHALL be empty cells so that no day appears twice. Each day SHALL list the open tasks due that day in the viewer's zone, with the same selection as Day and Week: deleted and archived-project tasks left out, completed tasks included only when the Calendar's Show completed tasks choice is on. Completed titles SHALL be struck through and announce their completed status, including the focused-day list on a phone, and SHALL be counted in visible task counts and overflow controls but not planned capacity. Completed tasks SHALL be selectable and openable, but SHALL NOT be rescheduled from the calendar. Identical task rows and the same visibility choice SHALL produce identical cells after sync. The view SHALL render from local data and work offline.

#### Scenario: Open the month offline
- **WHEN** the device is offline and the user presses `g m`
- **THEN** the current month renders with every open dated task in its day's cell

#### Scenario: Week start and zoned dues
- **WHEN** the first day of the week is `sun` and a task is due `02:00 Asia/Tokyo` on the 12th viewed from Berlin
- **THEN** each row of the grid starts on a Sunday and the task appears in the cell of the 11th

#### Scenario: Range switch keeps the date
- **WHEN** the user is on the Week view of 2026-11-18 and chooses Month
- **THEN** November 2026 opens, and choosing Day from there opens 2026-11-18

#### Scenario: Completed work in a month cell
- **WHEN** Show completed tasks is on and an open task and a completed task are due on the same day
- **THEN** both appear in the existing order, the completed title is struck through, only the open task counts towards capacity, and on a phone the count includes both and the focused-day list shows both

#### Scenario: Three months on this device
- **WHEN** the user chooses "Months shown: 3" from the page's menu in November 2026 and reloads
- **THEN** November, December and January are stacked with their names, the title reads "Nov 2026 – Jan 2027", 30 November appears only in November's grid, and another device still shows one month

### Requirement: Cell contents
A day cell SHALL list timed tasks first in time order, then the others by priority and position, each showing its time when it has one, its title and its priority. Each task row in a cell SHALL be one quiet line: a small round mark in its Colour by hue, the time in the faint tone when it has one, and the title in the strong tone, with no fill; an event's row SHALL have a square mark in its calendar's colour. Rows in cells of days before today SHALL be dimmed to the faint tone, and completed rows struck through. Today's day number SHALL stand in an accent-filled circle. When a cell holds more tasks than fit, it SHALL show the first ones and a "+N more" control that expands the cell. A cell whose tasks carry estimates SHALL show the planned total against the device's day length in the muted tone with tabular figures, marked in the danger tone when over capacity, like a Day column. With the device's "Count meetings in capacity" option on (OpenSpec `time-blocking` "Grid preferences"), the total SHALL add the day's event minutes, a cell with counted event minutes SHALL show the line even without estimated tasks, and a cell over only with meetings SHALL be marked in the warning tone with "Over with meetings", exactly as a Day column.

#### Scenario: Crowded day
- **WHEN** a day has seven open tasks and the cell fits three
- **THEN** the cell shows three tasks and "+4 more", and activating it shows all seven without leaving the grid

#### Scenario: Over capacity
- **WHEN** a day's open tasks total 9 hours of estimates with an 8-hour day length
- **THEN** the cell shows `9h / 8h` in the danger tone marked as over capacity

#### Scenario: Filled rows
- **WHEN** a cell holds a task of the orange project "Home" at 10:00 and a task without a project
- **THEN** the first row shows an orange round mark, "10:00" in the faint tone and its title, the second the Inbox hue's mark and its title, both without a fill

#### Scenario: Past days dimmed
- **WHEN** the month grid shows the 3rd and today is the 10th
- **THEN** the rows in the cell of the 3rd are in the faint tone, and the rows of the 10th and later are not

#### Scenario: A meeting-only day
- **WHEN** the option is on and the 12th has 3 hours of busy meetings and no estimated task
- **THEN** the cell of the 12th shows `3h / 8h` in the muted tone

#### Scenario: Over with meetings in the month
- **WHEN** the option is on and the 14th has 6 hours of task estimates and 3 hours of meetings with an 8-hour day length
- **THEN** the cell shows `9h / 8h` in the warning tone with "Over with meetings"

### Requirement: Reschedule from the grid
Dragging a task onto another day SHALL set its due date to that day and keep its time and zone; with a task selected, Left and Right SHALL move it one day and Up and Down one week, following it into the next month when needed. Each move SHALL be one ordinary due edit: applied locally first, queued offline, converging by last-writer-wins. Tasks the user may not edit SHALL not be draggable or movable.

#### Scenario: Drag keeps the time
- **WHEN** the user drags a task due Tuesday 14:30 onto the following Thursday
- **THEN** the task is due that Thursday at 14:30 immediately and the cell shows it

#### Scenario: Move by a week offline
- **WHEN** the device is offline, a task is selected and the user presses Down
- **THEN** the task moves to the same weekday of the next week at once and the change is uploaded on the next sync

#### Scenario: Two devices move the same task
- **WHEN** device A moves a task to the 20th and device B to the 24th, both offline, and both sync
- **THEN** every device shows the task on the date written with the greater timestamp

#### Scenario: Viewer of a shared project
- **WHEN** the user is a viewer of the shared project a task belongs to
- **THEN** the task is shown but cannot be dragged or moved with the keys

### Requirement: Keyboard in the month
The grid SHALL be a keyboard grid: with no task selected, arrows move the focused day; `j` and `k` select the next and previous task of the month in grid order; Enter opens the selected task; `q` quick-adds a task due on the focused day; Escape clears the selection; `[`, `]` and `t` go to the previous month, the next month and today. With several months shown, the arrows and `j` and `k` SHALL continue across the stacked months in date order, `[` and `]` SHALL move the shown months by one month, and `t` SHALL show the current month first. No action SHALL require a pointer.

#### Scenario: Add on a day
- **WHEN** the user focuses the 15th with the arrows and presses `q`, types "Dentist" and presses Enter
- **THEN** a task "Dentist" due on the 15th appears in that cell with no network round trip

#### Scenario: Select and open
- **WHEN** the user presses `j` twice and Enter
- **THEN** the second task of the month in grid order opens in the detail panel

#### Scenario: Across stacked months
- **WHEN** two months are shown, 30 November is focused and the user presses Right
- **THEN** 1 December is focused in the second grid

#### Scenario: Step one month
- **WHEN** November to January is shown and the user presses `]`
- **THEN** December to February is shown

### Requirement: Month on narrow screens
Below 640 px the grid SHALL show each day's tasks as marks instead of titles: up to three round dots in a row under the day's number, for the ones spanning the day, then the ones due that day, then the day's events, each in its Colour by hue (an event's in its calendar's colour, drawn as a ring), dimmed on a past day or for a completed task. Projected occurrences of repeating tasks SHALL NOT be marked in the grid; they stay in the focused day's list. The chosen day's number SHALL stand in a filled circle, in the accent when it is today. The marks SHALL be decoration: each day's accessible name SHALL keep its date and its counts of tasks and events. The focused day's tasks SHALL be listed under the grid with the same rows, selection and actions as a list. Below 640 px one month SHALL be shown whatever the months shown on the device, and the setting SHALL be kept for wider screens. Nothing SHALL overflow horizontally. The marks SHALL be drawn from local rows only, offline as online, so two devices holding the same synced tasks draw the same marks.

#### Scenario: Phone layout
- **WHEN** the Month view is opened at 360 px width
- **THEN** the seven columns fit without horizontal scroll, each day shows its dots, and tapping a day lists its tasks below the grid

#### Scenario: Marks in their project's colour
- **WHEN** Colour by is Project, and the 12th holds two tasks of a blue project and two tasks of a green project at 390 px
- **THEN** the 12th shows two blue dots and one green dot, and it is announced with its date and "4 tasks"

#### Scenario: Repeating occurrences stay in the list
- **WHEN** a task repeats every day and the Month is shown at 390 px
- **THEN** the days after its due date show no dot for it, and tapping one of them lists the occurrence under the grid

#### Scenario: Marks by label
- **WHEN** Colour by is Label and a task on the 12th carries a red label
- **THEN** its dot is red, whatever its project's colour

#### Scenario: Several months on a phone
- **WHEN** the device shows three months and the window narrows to 390 px
- **THEN** one month is shown with the focused day's list under it, and widening the window shows three months again

### Requirement: Add with the pointer in the month
A double-click on an empty part of a Month day cell SHALL open the add dialog with that date; a right-click there, or a long press of 500 ms on touch, SHALL open the calendar's add menu for that date. Day cells SHALL show a hover state under a fine pointer. The existing `q` on the focused day SHALL stay the keyboard equivalent. The task SHALL be created locally with no network round trip.

#### Scenario: Double-click a day
- **WHEN** the user double-clicks an empty part of the 15th, types "Dentist" and presses Enter
- **THEN** a task "Dentist" due on the 15th appears in that cell at once

#### Scenario: Hover
- **WHEN** a fine pointer moves over the 16th
- **THEN** the 16th's cell shows the hover surface and the 15th's does not

#### Scenario: Double-click on a task row
- **WHEN** the user double-clicks a task row inside a cell
- **THEN** the task opens as before and no add dialog appears

### Requirement: The chosen day is marked
At every width the focused day of the Month grid SHALL be marked by a filled circle behind its day number in the strong text tone with the number in the surface tone, the strongest mark of the grid; today, when not focused, SHALL show its number in the accent text tone without a fill, and today focused SHALL be a filled accent circle. The number SHALL keep a 4.5:1 contrast against its fill in light and dark, and no outline or ring SHALL mark the focused day, so that the keyboard focus ring stays distinct. The focused cell SHALL carry `aria-selected="true"` and today's cell `aria-current="date"`. The keyboard focus ring of the cell SHALL be unchanged.

#### Scenario: Tap another day on a phone
- **WHEN** at 390 px today is the 4th and the user taps the 12th
- **THEN** the 12th's number is in a filled ink circle and announced as selected, the 4th's number is accent text without a fill, and the list under the grid shows the 12th's tasks

#### Scenario: Today chosen
- **WHEN** the Month opens on the current month
- **THEN** today's number is a filled accent circle and no other day is filled
