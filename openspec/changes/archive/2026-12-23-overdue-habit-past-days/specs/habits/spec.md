## MODIFIED Requirements

### Requirement: Month history
The detail panel of a habit SHALL show a grid of one month's days, starting with the current month, navigable to other months with buttons and the keyboard. Each scheduled day SHALL read as done, tiny, skipped, missed (scheduled before the current occurrence, no record), pending or upcoming; unscheduled days are blank. Colours SHALL come from the design tokens, states SHALL also differ by glyph, and each day's state SHALL be exposed to assistive technology. The grid is local. While Habits is on, a scheduled day before the current occurrence, in the grid or in the thread, SHALL open Done, Tiny, Skipped and Clear: Done, Tiny and Skipped SHALL write that date's occurrence record (the derived id, `completed_at`, `skipped` and `tiny` as chosen) without moving the series, and Clear SHALL tombstone it so the day reads as missed; each SHALL work offline with one Undo and converge like any occurrence record. While a habit is overdue, its current occurrence and the scheduled days after it up to the day before the logical today SHALL open Done, Tiny and Skipped too, and Clear only where a record exists. On a later day they SHALL write that day's record without moving the series. On the current occurrence, for a habit without a target or an amount, they SHALL act on it as on its own day: the record is written and the series moves to its next scheduled date without a record. That date may still be before the logical today, but the series SHALL NOT pass the logical today without a record. The habits route, the CLI, MCP's `log_habit` and routines SHALL log these days the same way. A date before the series' first scheduled date or after the logical today SHALL not be editable, and the logical today stays with the check-in. On screen, in the grid, the thread, the week board, the year and the day's counts, those open days of an overdue habit SHALL read as missed and its logical today as pending, as for a habit that is not overdue, while its streaks and numbers keep counting the current occurrence as pending.

#### Scenario: October at a glance
- **WHEN** a habit with `every weekday` was done on every weekday of October up to the 13th except the 6th, which was skipped, and the user opens it on the 14th
- **THEN** the grid marks 1, 2, 5, 7–9, 12 and 13 as done, the 6th as skipped, weekends blank, the 14th as pending and the later weekdays as upcoming

#### Scenario: Previous month offline
- **WHEN** the device is offline and the user moves to September
- **THEN** September renders from the records already on the device, with no request

#### Scenario: Screen reader
- **WHEN** a screen reader user moves through the grid
- **THEN** each day is announced with its date and state, such as "6 October, skipped"

#### Scenario: Fill in a forgotten day
- **WHEN** Read is due today and yesterday was missed because the user forgot to tick it, and they choose Done on yesterday
- **THEN** yesterday shows as done, the streak and kept count it, the series is still due today, and one Undo clears it

#### Scenario: Clear a wrong tick
- **WHEN** the user chooses Clear on a day that was marked done by mistake
- **THEN** the day reads as missed, it leaves Completed, and the record is a tombstone in the export

#### Scenario: Edited on two devices
- **WHEN** device A marks the 9th as done and device B marks it as skipped, both offline, and both sync
- **THEN** every device holds one record for the 9th in the state written with the greater timestamp

#### Scenario: Fill in an overdue habit
- **WHEN** Stretch, `every day`, was last checked in on Sunday and stands on Monday, today is Wednesday, and the user chooses Done on Tuesday and then on Monday in the grid
- **THEN** before that, Monday and Tuesday read as missed and today as due; Tuesday becomes done and Stretch still stands on Monday; then Monday is done and Stretch is due today, not late; each change has one Undo, and Clear is not offered on Monday or Tuesday before they hold a record

#### Scenario: Logged by date through the route
- **WHEN** a script posts `{"date": "<Monday>", "state": "skipped"}` to Stretch's log route while Stretch stands on Monday, today is Wednesday and Tuesday is done
- **THEN** Monday is skipped and Stretch is due today, not tomorrow

### Requirement: The week board
While Habits is on, the Habits screen from 640 px up SHALL use the width of the window and show its open habits as a week board: a column per day of the seven days ending on the logical today, headed with the weekday and the date and today marked, and per habit one row with its colour, title, anchor and measure, a mark per day, its current streak and its menu, in the groups of the part of the day. A day's mark SHALL draw the day's state, differing by shape as well as colour, and SHALL be named with its date and state. Today's mark SHALL check in, take back or add a step exactly as the check button does. An earlier scheduled day's mark SHALL set the day to done, or clear a done or tiny day, without moving the habit, except on the day an overdue habit stands on, which moves it as "Month history" says; an amount habit's mark SHALL open Set amount for that day. An overdue habit's days from the one it stands on up to yesterday SHALL be such earlier scheduled days, and its today's mark SHALL check in as the check button does. A day the habit does not repeat SHALL not be a control. Every change SHALL be one batch with one Undo, SHALL work offline and SHALL converge as the same change does elsewhere. Below 640 px the screen SHALL keep its rows.

#### Scenario: Tick yesterday from the board
- **WHEN** the person opens Habits at 1280 px and clicks yesterday's mark of Stretch, which was missed
- **THEN** yesterday's Stretch is done, its mark fills, Stretch is not moved, and one Undo reverts it

#### Scenario: Today on the board
- **WHEN** the person clicks today's mark of Read
- **THEN** Read is checked in for today and the mark is pressed; a second click takes the check-in back

#### Scenario: A day off
- **WHEN** Run repeats `every mon, wed, fri` and the board shows a Tuesday
- **THEN** Run's Tuesday is a small dot that cannot be pressed

#### Scenario: Narrow
- **WHEN** the window is 600 px wide with the phone screens off
- **THEN** the screen shows the habit rows, not the board

#### Scenario: An overdue habit on the board
- **WHEN** Stretch, `every day`, has stood on Monday since it was last checked in, and the person opens Habits on Wednesday at 1280 px
- **THEN** Monday's, Tuesday's and today's marks are controls; clicking Tuesday's makes it done without moving Stretch, clicking Monday's makes it done and Stretch due today, and clicking today's checks Stretch in

### Requirement: Habits on a phone
While Habits is on and the phone screens are on below 768 px, the Habits screen SHALL be drawn for the phone: the phone header with **New habit** in its bar and the day's progress as its lead line; a strip of the seven days ending on the logical today, today chosen; then the habits grouped by part of the day, each as one row with a ring of at least 44 px in the habit's hue, the title on up to two lines, one line with the anchor and the measure, and the last seven days as small read-only marks. A tap on the ring SHALL act on the chosen day; a hold on the row SHALL open the row's actions as a sheet; a tap on the title SHALL open the habit page. Choosing an earlier day SHALL list only the habits with that day in their history, an overdue habit included on the day it stands on and on the scheduled days after it, draw each ring with that day's state, and let a tap set it: a missed, skipped or rest day, or such a day of an overdue habit, becomes done, a done or tiny day is cleared, and an amount habit opens Set amount for that day. Each action SHALL be one batch with one Undo, SHALL work offline, and SHALL converge as the same action does on the desktop screen. With the switch off or from 768 px the screen SHALL be the desktop screen.

#### Scenario: Check in with a thumb
- **WHEN** the phone screens are on at 390 px and the person taps the ring of Read
- **THEN** today's occurrence of Read is completed, the ring fills, and one Undo reverts it

#### Scenario: Fix yesterday
- **WHEN** the person chooses yesterday in the day strip, where Stretch was missed, and taps Stretch's ring
- **THEN** yesterday's Stretch is done, the series does not move, and the day strip's ring for yesterday shows one more kept

#### Scenario: A hold
- **WHEN** the person holds Read's row
- **THEN** a sheet offers Check in, the tiny version, Skip this day, Open and Edit

#### Scenario: Off
- **WHEN** the phone screens are off, or the window is 768 px wide
- **THEN** the Habits screen is the desktop screen

#### Scenario: An overdue habit on an earlier day
- **WHEN** Stretch, `every day`, has stood on Monday since it was last checked in, and on Wednesday the person chooses Tuesday in the day strip and taps Stretch's ring, then chooses Monday and taps it
- **THEN** Stretch is listed on both days; Tuesday becomes done without moving Stretch, and Monday becomes done and Stretch due today
