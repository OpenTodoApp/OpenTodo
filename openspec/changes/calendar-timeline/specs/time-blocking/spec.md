## ADDED Requirements

### Requirement: The day as a line
Day SHALL have two looks, the hour grid and a line, switched by a checked **Time grid** item in the page's menu. Until the person chooses, a device SHALL show the line below 640 px and the grid from 640 px; the choice SHALL be kept on the device, apply at every width and never sync. The line SHALL list, first, what the grid shows above its hours (all-day events, spans, deadlines and tasks without a time, folding as the lane does), then the day's timed tasks, events, slots and projected occurrences by start time. A timed item SHALL show its title, its start and end, and its length by its height, within a minimum of one touch target and a maximum; a task without an estimate SHALL count as its drawn 30 minutes and be told apart as in the grid. Two consecutive items at least 30 minutes apart SHALL have the free time between them written out. Items whose times overlap SHALL follow each other by start with the overlap marker. Today's line SHALL mark the current time where it falls, updated while the view is open. A task the person may edit SHALL carry its completion circle; events and projected occurrences SHALL carry none. Colour by, the filter, Show completed tasks, selection, opening and the keys that move or resize the selected task SHALL work as in the grid. A horizontal swipe SHALL move one day. The line SHALL render from local data, work offline, and show the same items on devices holding the same rows and choices.

#### Scenario: A day on a phone
- **WHEN** a device without a stored choice opens Day at 390 px with a run at 8:00 for 45 minutes and a calendar event "Standup" at 9:30
- **THEN** both stand on one line in that order with "45m free" between them, the run has a completion circle and "Standup" has none

#### Scenario: A day on a desktop
- **WHEN** a device without a stored choice opens Day at 1280 px
- **THEN** the hour grid is shown, and unchecking Time grid in the menu shows the line, still there after a reload and not on another device

#### Scenario: Now in a free hour
- **WHEN** it is 12:10 and the day has an item ending at 11:30 and the next at 13:00
- **THEN** the current time is marked between the two, with 50 minutes free until the next

#### Scenario: Overlapping items
- **WHEN** a task at 10:00 for 90 minutes and an event at 10:30 are on the same day
- **THEN** the task comes first, the event follows without free time between them, and both carry the overlap marker

#### Scenario: Nothing planned
- **WHEN** the day has no items
- **THEN** the line shows the Calendar's empty state and adding a task works as in the grid

### Requirement: Planning shows the time grid
While a task is being placed, the planning list is open or a re-plan preview is shown, Day SHALL show the hour grid whatever its look, and SHALL return to the chosen look afterwards without changing the stored choice.

#### Scenario: Schedule from a list
- **WHEN** Day's look is the line and the user presses `s` on a task in Today
- **THEN** Day opens on the hour grid in placement mode, and after Enter the line shows the task at its new time

### Requirement: Three days
The Calendar SHALL have a 3 days mode between Day and Week at every width, reachable from the range switch, `/3days[/YYYY-MM-DD]`, `g` then `3` and the command palette, and remembered on the device like the other modes. It SHALL show three consecutive days on the hour grid, starting on the anchor day (today without a valid date in the address), with everything the Week's grid does. Previous, Next and their keys SHALL move three days, and so SHALL a horizontal swipe on a touch screen (a mostly vertical move scrolls, and a drag or a placement never swipes). A device that had chosen the time grid for the Week on a phone, and whose last mode was Week, SHALL open 3 days instead, once. The mode SHALL render from local data, work offline, and never sync or write an op.

#### Scenario: Three days from Wednesday
- **WHEN** the user opens 3 days on Wednesday the 14th
- **THEN** the 14th, 15th and 16th are shown side by side, and Next shows the 17th to the 19th

#### Scenario: Swipe on a phone
- **WHEN** the user swipes left across 3 days on a 390 px screen
- **THEN** the next three days are shown

#### Scenario: Switching keeps the date
- **WHEN** the user goes from Day on 18 November to 3 days, then to Month
- **THEN** 3 days starts on the 18th and Month shows November

#### Scenario: The former phone choice
- **WHEN** a phone with the Week's Time grid turned on and Week as its last mode opens the Calendar after the update
- **THEN** 3 days opens, and choosing Week shows the agenda

### Requirement: Complete a task from its block
In the hour grid of Day, 3 days and Week, the block of a task the person may edit SHALL show the task's completion circle when the block is at least 96 px wide; a narrower block SHALL show its title only and be completed as before. The circle SHALL be a checkbox named after the task with its hit area inside the block, and using it SHALL NOT select, open, drag or resize the block. Completing SHALL offer Undo, and a completed task shown by Show completed tasks SHALL have a checked circle that reopens it. Events and projected occurrences SHALL have no circle. Completing and reopening SHALL be the ordinary completion op: applied at once, queued offline, and converging like a completion made in any list.

#### Scenario: Tick a block
- **WHEN** the user presses the circle of the 10:00 block in 3 days on a 390 px screen
- **THEN** the task is completed with Undo offered, the block leaves the grid while Show completed tasks is off, and nothing is selected or opened

#### Scenario: A narrow block
- **WHEN** two overlapping tasks leave each block 60 px wide
- **THEN** neither shows a circle, and selecting one and pressing the completion key completes it

#### Scenario: Offline on two devices
- **WHEN** a task is ticked in the grid on an offline phone while a laptop renames it, and both sync
- **THEN** both devices show the task completed under its new name

#### Scenario: No permission
- **WHEN** a member who may only view a shared project opens the Week
- **THEN** its blocks have no circle

## MODIFIED Requirements

### Requirement: Day and Week calendar views
The client SHALL provide Day, 3 days and Week views as one Calendar destination, reachable by `g d`, `g 3` and `g w` and from the sidebar (the last mode remembered per device), using the page header (the range as title, with Today, previous, next and the range switch as actions) and showing a 15-minute grid (Day also as a line, see "The day as a line"; the Week below 640 px as an agenda, see "Planning list and phone agenda") from a configurable start to end hour (default 06:00 to 22:00, scrollable beyond). The grid SHALL be the content column's own scroller. The views SHALL render from the local store and work offline.

#### Scenario: Open the week offline
- **WHEN** the device is offline and the user presses `g w`
- **THEN** the current week renders with every timed task as a block and date-only tasks in each day's lane

### Requirement: Planning list and phone agenda
The list of tasks to plan SHALL open in the shell's panel slot with a design-system picker for its source, from Day, 3 days, Week, Month and Plan. Its source SHALL be one of the Inbox, tasks without a date, earlier tasks, a project, a label or a saved list view, chosen with the Combobox (typing narrows the choices), and SHALL be remembered on the device; a source that no longer exists SHALL read as the Inbox. It SHALL list the source's open tasks only (never completed or deleted ones, nor tasks of archived projects), a label's by due date then priority and a view's in the view's own order. It SHALL stay open while the user moves to another day, week or month and switches between Day, 3 days, Week, Month and Plan, and work with the range on screen. After `s` on a task in the list, Day, 3 days and Week SHALL take the keys for the placement (arrows move it, Enter places it, Escape cancels it without closing the list) and SHALL then return focus to the list. Only its close button, Escape outside a placement, or opening a page outside the Calendar SHALL close it. Whether it is open SHALL be remembered on the device: closing it with its close button, Escape or the menu item remembers it closed, opening it remembers it open, and from 1024 px Day, 3 days, Week, Month and Plan SHALL open it again on arrival while it is remembered open and the panel slot is empty; a task opened from the Calendar, or leaving the Calendar, SHALL not change what is remembered. Below 640 px the Week SHALL render as a vertical agenda grouped by day.

#### Scenario: Week on a phone
- **WHEN** the user opens the Week on a 390 px screen
- **THEN** the days are listed vertically with their tasks, and no seven-column grid is rendered

#### Scenario: Planning list in the panel slot
- **WHEN** the user opens the list of tasks to plan from the Calendar
- **THEN** it opens in the shell's panel slot with a picker for its source, and the grid stays in the content column

#### Scenario: The list stays open while the user moves through the Calendar
- **WHEN** the user opens Plan from a list in the Day, presses the next-day chevron, switches to Week and then to Month
- **THEN** the list is still open after each step, and pressing `s` on one of its tasks in the Month puts the task on the focused day

#### Scenario: Leaving the Calendar closes the list
- **WHEN** the planning list is open and the user opens Today
- **THEN** the panel slot is empty

#### Scenario: Place from the list with the keyboard
- **WHEN** the planning list is open in the Week, the user focuses a task in it, presses `s`, presses the down arrow twice and Enter
- **THEN** the task's due becomes that day 30 minutes after the first proposed time as one undoable change, the list stays open, and focus is on the next task in the list

#### Scenario: Escape cancels the placement first
- **WHEN** the user presses `s` on a task in the list and then Escape
- **THEN** the placement ends without a change, the list stays open, and focus is back on that task

#### Scenario: Plan from a label
- **WHEN** the user has labelled three open tasks "week", opens Plan from a list and picks the label "week" by typing "wee"
- **THEN** the list shows those three tasks, and after a reload the list opens on "week" again

#### Scenario: Plan from a saved view
- **WHEN** the user picks the saved view "Urgent" (`p1`) as the source
- **THEN** the list shows the open tasks the view shows, in the view's order, and no completed task even when the view shows completed tasks

#### Scenario: The source is gone
- **WHEN** the remembered source is a label that was deleted on another device
- **THEN** the list shows the Inbox

#### Scenario: The list is open again on return
- **WHEN** on a 1280 px screen the user opens Plan from a list in the Week, opens Today and then the Week again
- **THEN** the planning list is open, and after closing it with its close button, opening Today and the Week again, the panel slot is empty

#### Scenario: Three days on a phone
- **WHEN** the user wants the hour grid on a 390 px screen on Wednesday the 14th and opens the view menu from the Week
- **THEN** choosing 3 days shows the 14th, 15th and 16th as columns of the time grid, and the Week's own menu has no Time grid item

#### Scenario: Not on a phone
- **WHEN** the planning list was left open and the user opens the Week on a 390 px screen
- **THEN** the list does not open by itself

### Requirement: Calendar chrome on a phone
Below 768 px every view of the Calendar destination (Day, 3 days, Week, Month, Quarter and Plan) SHALL have at most two rows of chrome above its content: the shell's bar, with the period as its title, and one row that holds the way to move in time and the view. The row SHALL show Previous, Today and Next at its start and, at its end, one button that shows the current view's name and opens Day, 3 days, Week, Month, Quarter and Plan as a menu, the current view announced as checked. Choosing a view from the menu SHALL keep the anchor date, as the switch does from 768 px. Previous, Next and Today SHALL keep their accessible names ("Previous week", "Next week", "Today" and the like per view) and their shortcuts, and the views SHALL keep theirs. The view button's accessible name SHALL contain the view's name it shows, and the menu SHALL follow the menu keyboard model (arrow keys, Enter, Escape returning focus to the button). Every control of the row SHALL be at least 44 × 44 px on a touch screen, and the row SHALL stay one row at 360 px in every interface language. Where the account has other calendars, the Calendars toggle SHALL be an item of the page's menu below 768 px, checked while their events show, and SHALL NOT be in the row. A project's Calendar layout SHALL show the calendar's controls as the same single row in the project's header, followed by its Calendar options button. From 768 px the header SHALL be as it was: the six-part view switch and the Calendars button beside Previous, Today and Next. The row is device chrome only: it reads and writes no task data, and works offline like the views.

#### Scenario: The Week on a small phone
- **WHEN** the Week is open on a 360 px touch screen
- **THEN** the bar shows the week's dates as its title, the row under it shows Previous week, Today, Next week and a button reading "Week", and the first day starts directly under that row

#### Scenario: Choose a view
- **WHEN** the user taps "Week" in the row while the week of 18 November is shown, and chooses Month
- **THEN** November opens, and the button reads "Month"

#### Scenario: Choose a view by keyboard
- **WHEN** the user focuses the view button in the Day, presses Enter, ArrowDown and Enter
- **THEN** 3 days opens on the same date

#### Scenario: Move in time
- **WHEN** the user taps Next month in the Month's row on a phone, then Today
- **THEN** the next month is shown, then the current month, and `[`, `]` and `t` do the same from a keyboard

#### Scenario: Other calendars
- **WHEN** a user with a subscribed calendar opens the Day on a phone and opens the "…" menu
- **THEN** the menu has Calendars, checked, and choosing it hides the calendar's events on this device; the row under the bar still holds only Previous, Today, Next and the view

#### Scenario: A project's Calendar layout
- **WHEN** the project "Home" shows its Calendar layout on a 360 px screen
- **THEN** the calendar's controls are one row of the project's header: Previous, Today, Next, the view button and Calendar options

#### Scenario: Wider screens
- **WHEN** the Week is open on a 768 px or a 1280 px screen
- **THEN** the header shows Previous, Today, Next and the switch Day, 3 days, Week, Month, Quarter, Plan
