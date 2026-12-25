## ADDED Requirements

### Requirement: A calm calendar header
From 768 px the header of Day, Week and Month SHALL show the period as its title, then Previous, Today, Next and a switch of three parts: Day, Week and Month. Quarter and Plan SHALL be choices of the page's menu, announced as checked while shown, and choosing one SHALL keep the anchor date as the switch does. Their shortcuts and addresses SHALL not change. While Quarter or Plan is shown, the switch SHALL show no part as pressed. The time grid SHALL draw a line at each full hour only; placing, dragging and resizing SHALL still snap to 15 minutes. Today's now line SHALL be drawn in the accent tone. Saturday's and Sunday's columns, or the days the user's week marks as weekend, SHALL lie on a faint tint that keeps every block's contrast. The header reads and writes no task data and works offline.

#### Scenario: Three views in the switch
- **WHEN** the Week is open on a 1280 px screen
- **THEN** the header shows Previous, Today, Next and Day, Week, Month with Week pressed, and the page's menu holds Quarter and Plan

#### Scenario: Plan from the menu
- **WHEN** the user chooses Plan in the page's menu while the week of 21 December is shown
- **THEN** the Plan opens on 21 December, Plan is checked in the menu, and no part of the switch is pressed

#### Scenario: Shortcuts unchanged
- **WHEN** the user presses the Plan shortcut from the Month
- **THEN** the Plan opens, as before

#### Scenario: Hour lines, quarter-hour placement
- **WHEN** the user drags a block in the Week
- **THEN** the grid shows only hour lines, and the block lands on the nearest 15 minutes

## MODIFIED Requirements

### Requirement: Tasks as calendar blocks
A visible task (open by default, also completed when Show completed tasks is on) with a due date and time SHALL appear as a block at that time, sized by its estimate, or by a 30-minute default rendered distinctly when unestimated. Tasks due that day without a time SHALL appear in the day's all-day row above the grid (see "Unscheduled lane on a touch screen"). A task block SHALL be drawn as a soft fill of its project's palette hue (the Inbox hue for a task without a project) with the strong text tone for its title, and SHALL begin with the task's completion circle in the solid hue, never as a white box with a coloured border; the circle SHALL meet 3:1 against the fill. The circle SHALL complete the task with Undo, like a list row's checkbox, and SHALL be absent on a read-only task. A block of an hour or longer SHALL show its time range on a second line; a shorter block SHALL be one line, its start time after the title in the muted tone. An unestimated block SHALL have a dashed outline. A block on a day before today, and a block whose task is a completed occurrence shown by a view, SHALL be dimmed to the faint tone with its fill lightened, so the past reads as past at a glance. Today's grid SHALL carry one now line across its column at the current time, updated while the view is open, and no other day SHALL carry one. The selected block SHALL keep the accent ring as the one selection style. Blocks and lanes SHALL render from local data while offline and SHALL reflect converged task rows after sync.

#### Scenario: Unestimated block
- **WHEN** a task due today at 10:00 has no estimate
- **THEN** it appears as a 30-minute block with a dashed outline and no duration label, and its tooltip explains the dashed outline and offers Set estimate

#### Scenario: Completed tasks
- **WHEN** a task shown as a block is completed while Show completed tasks is off
- **THEN** it leaves the grid and the day's planned total decreases accordingly

#### Scenario: Completed task stays visible when opted in
- **WHEN** a task shown as a block is completed while Show completed tasks is on
- **THEN** it stays at the same due date and time with a struck-through title and an accessible completed status, and the day's planned total decreases accordingly

#### Scenario: Complete from the block
- **WHEN** the user activates the circle of the block "Plan the team offsite"
- **THEN** the task is completed through the op log, Undo is offered, and the block leaves the grid unless Show completed tasks is on

#### Scenario: Capacity as a bar
- **WHEN** a day has 2 h 50 planned of 8 h with five unestimated tasks
- **THEN** the lane shows a capacity bar whose tooltip reads "2 h 50 of 8 h planned · 5 tasks without estimate"

#### Scenario: Filled block in the project hue
- **WHEN** a task of the blue project "Work" is due today at 14:00 with a 1 h estimate
- **THEN** its block has the blue soft fill, a blue completion circle before the title, the title in the strong text tone and "14:00–15:00" under it, in light and in dark

#### Scenario: A short block is one line
- **WHEN** a task is due at 16:00 with a 45-minute estimate
- **THEN** its block shows the circle, the title and "16:00" on one line

#### Scenario: Yesterday is dimmed
- **WHEN** the Week shows yesterday with two open timed tasks
- **THEN** both blocks are drawn in the faint tone with a lightened fill, today's blocks are not, and both remain draggable and keyboard-movable as before

#### Scenario: Now line on today only
- **WHEN** the Week is open at 10:17
- **THEN** today's column shows an accent line at 10:17 that moves as time passes, and the other six columns show none

### Requirement: Unscheduled lane on a touch screen
On a computer with a mouse, from 768 px, the date-only tasks and all-day chips of Day and Week SHALL share one all-day row under the day names, shown only while some day of the range has at least one; a day with none SHALL draw nothing in it, no box and no label. Each day SHALL show at most three rows there, then "+N more", which shows the day's every row until folded, remembered on this device per day as the all-day strip is, never synced. While a task or block is dragged, the row SHALL show under every day as the drop target that removes the time, even when it was hidden. On a touch screen, or in a window narrower than 768 px, a Day or Week day holding date-only items SHALL show them as one line: the chips that fit and "+N", folded by default. Activating the line SHALL show or fold the day's rows, and the choice SHALL be kept on this device only, never synced, apply to every day's line and survive reloads, offline included; after a choice to fold, every non-empty line SHALL fold. While the keyboard selection is a task of a folded line, that line SHALL show its rows. A folded line SHALL remain the day's drop target. The all-day rows SHALL scroll inside one region of the sticky header no taller than three and a half rows or a quarter of the screen, so the hour grid keeps most of the screen. At every width the now line, ghosts and overlap lists of the hour grid SHALL stay below the sticky header and never paint over the all-day rows.

#### Scenario: Seven tasks on a phone
- **WHEN** a phone shows today's Day with seven date-only tasks and no stored choice
- **THEN** one line shows "all day", the first chips that fit and "+5", and the hour grid fills the rest of the screen

#### Scenario: Opened and remembered
- **WHEN** the person taps the line and reloads the Calendar on the same phone
- **THEN** the rows show in a region that scrolls after three and a half rows, and a tap folds them again

#### Scenario: Dropping on a folded lane
- **WHEN** a block is dragged onto a folded line
- **THEN** the task keeps its date and loses its time, as on an open row

#### Scenario: Now line under the header
- **WHEN** the grid is scrolled so the current time is under the sticky header
- **THEN** the now line is hidden behind the header and does not cross the row

#### Scenario: A week with no date-only tasks
- **WHEN** a desktop with a mouse shows a Week in which every task has a time
- **THEN** no all-day row is drawn, and dragging a block shows the row under every day as a drop target

#### Scenario: Desktop unchanged
- **WHEN** a desktop with a mouse shows a Week whose Friday has six date-only tasks and Wednesday none
- **THEN** Friday shows three rows and "+3 more", Wednesday shows nothing under its name, and "+3 more" shows all six on this device until folded

### Requirement: Calendar chrome on a phone
Below 768 px every view of the Calendar destination (Day, Week, Month, Quarter and Plan) SHALL have at most two rows of chrome above its content: the shell's bar, with the period as its title and Today among its actions, and one row that holds Previous at its start, a segmented control of Day, Week and Month, and Next at its end. Quarter and Plan SHALL be checked choices of the page's menu, and while one is shown no segment SHALL be pressed. Choosing a view SHALL keep the anchor date, as the switch does from 768 px. Previous, Next and Today SHALL keep their accessible names ("Previous week", "Next week", "Today" and the like per view) and their shortcuts, and the views SHALL keep theirs. The segmented control SHALL be one group named "Calendar range", its segments announced as pressed or not, reachable with Tab and arrow keys. Every control of the row SHALL be at least 44 × 44 px on a touch screen, and the row SHALL stay one row at 360 px in every interface language. Where the account has other calendars, the Calendars toggle SHALL be an item of the page's menu below 768 px, checked while their events show, and SHALL NOT be in the row. A project's Calendar layout SHALL show the calendar's controls as the same single row in the project's header, followed by its Calendar options button. The row is device chrome only: it reads and writes no task data, and works offline like the views.

#### Scenario: The Week on a small phone
- **WHEN** the Week is open on a 360 px touch screen
- **THEN** the bar shows the week's dates as its title and Today, the row under it shows Previous week, Day, Week (pressed), Month and Next week, and the first day starts directly under that row

#### Scenario: Choose a view
- **WHEN** the user taps Month in the row while the week of 18 November is shown
- **THEN** November opens, and Month is pressed

#### Scenario: Choose a view by keyboard
- **WHEN** the user focuses the Day segment in the row, presses ArrowRight and Enter
- **THEN** the Week opens on the same date

#### Scenario: Plan on a phone
- **WHEN** the user chooses Plan in the page's menu on a phone
- **THEN** the Plan opens on the same date, and no segment of the row is pressed

#### Scenario: Move in time
- **WHEN** the user taps Next month in the Month's row on a phone, then Today in the bar
- **THEN** the next month is shown, then the current month, and `[`, `]` and `t` do the same from a keyboard

#### Scenario: Other calendars
- **WHEN** a user with a subscribed calendar opens the Day on a phone and opens the "…" menu
- **THEN** the menu has Calendars, checked, and choosing it hides the calendar's events on this device; the row under the bar still holds only Previous, the views and Next

#### Scenario: A project's Calendar layout
- **WHEN** the project "Home" shows its Calendar layout on a 360 px screen
- **THEN** the calendar's controls are one row of the project's header: Previous, the views, Next and Calendar options

#### Scenario: Wider screens
- **WHEN** the Week is open on a 768 px or a 1280 px screen
- **THEN** the header shows Previous, Today, Next and the switch Day, Week, Month, and the page's menu holds Quarter and Plan
