## MODIFIED Requirements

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
