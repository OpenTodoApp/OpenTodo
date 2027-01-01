# time-blocking Specification

## Purpose
Defines duration estimates on tasks and the time-blocking calendar: how estimates are entered and shown, how tasks are placed on a Day or Week grid by drag or keyboard, how overlaps and daily capacity are displayed, how lists filter by duration, and how all of it behaves offline and across devices.

## Requirements

### Requirement: Duration estimate field
A task SHALL have an optional `estimate_minutes` value, a positive integer of at most 10080 (one week). It SHALL be an additive field written through the operation log, editable offline and converging by last-writer-wins. Rows SHALL show it compactly (`15m`, `1h 30m`), and clearing it SHALL be possible.

#### Scenario: Set an estimate offline
- **WHEN** the device is offline and the user sets an estimate of 45 minutes
- **THEN** the row shows `45m` at once and the change is uploaded on the next successful sync

#### Scenario: Invalid estimate
- **WHEN** a client submits zero, a negative or fractional number, a string, or more than 10080
- **THEN** the write is rejected as invalid and the estimate is unchanged

#### Scenario: Concurrent estimate and due edits
- **WHEN** device A sets the estimate while device B moves the task to another time slot, both offline, and both sync
- **THEN** every device shows A's estimate and B's time, because they are separate fields

### Requirement: Estimate entry
The detail panel SHALL offer an estimate control that accepts shorthand (`15m`, `1h`, `1h30`, `90`) and presets (15, 30, 45, 60, 90, 120 minutes), reachable from the keyboard, and a shortcut on a selected row SHALL open it.

#### Scenario: Shorthand parsing
- **WHEN** the user types `1h30` and presses Enter
- **THEN** the estimate becomes 90 minutes

#### Scenario: Keyboard entry from the list
- **WHEN** a task is selected in a list and the user presses `e`
- **THEN** the estimate control opens focused for that task, and typing `20` then Enter sets 20 minutes

### Requirement: Day and Week calendar views
The client SHALL provide Day and Week views as one Calendar destination, reachable by `g d` and `g w` and from the sidebar (the last mode remembered per device), using the page header (the range as title, with Today, previous, next and a Day/Week control as actions) and showing a 15-minute grid from a configurable start to end hour (default 06:00 to 22:00, scrollable beyond). The grid SHALL be the content column's own scroller. The views SHALL render from the local store and work offline.

#### Scenario: Open the week offline
- **WHEN** the device is offline and the user presses `g w`
- **THEN** the current week renders with every timed task as a block and date-only tasks in each day's lane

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

### Requirement: Planning list and phone agenda
The list of tasks to plan SHALL open in the shell's panel slot with a design-system picker for its source, from Day, Week, Month and Plan. Its source SHALL be one of the Inbox, tasks without a date, earlier tasks, a project, a label or a saved list view, chosen with the Combobox (typing narrows the choices), and SHALL be remembered on the device; a source that no longer exists SHALL read as the Inbox. It SHALL list the source's open tasks only (never completed or deleted ones, nor tasks of archived projects), a label's by due date then priority and a view's in the view's own order. It SHALL stay open while the user moves to another day, week or month and switches between Day, Week, Month and Plan, and work with the range on screen. After `s` on a task in the list, Day and Week SHALL take the keys for the placement (arrows move it, Enter places it, Escape cancels it without closing the list) and SHALL then return focus to the list. Only its close button, Escape outside a placement, or opening a page outside the Calendar SHALL close it. Whether it is open SHALL be remembered on the device: closing it with its close button, Escape or the menu item remembers it closed, opening it remembers it open, and from 1024 px Day, Week, Month and Plan SHALL open it again on arrival while it is remembered open and the panel slot is empty; a task opened from the Calendar, or leaving the Calendar, SHALL not change what is remembered. Below 640 px the Week SHALL render as a vertical agenda grouped by day, or, while the device's **Time grid** choice in the page's menu is on, as the time grid of three consecutive days starting on the anchor day (today, or the day in the address). On that grid the previous and next controls and keys SHALL move three days, and a horizontal swipe across the grid SHALL do the same (a mostly vertical move scrolls, and a drag or a placement never swipes). The choice SHALL be stored with the device's grid preferences, off by default, and never synced.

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
- **WHEN** the user turns on Time grid in the Week's menu on a 390 px screen on Wednesday the 14th
- **THEN** the Week shows the 14th, 15th and 16th as columns of the time grid, swiping left shows the 17th to the 19th, and after a reload the grid is still shown on this device while another device keeps its agenda

#### Scenario: Not on a phone
- **WHEN** the planning list was left open and the user opens the Week on a 390 px screen
- **THEN** the list does not open by itself

### Requirement: Calendar follows the date and time preferences
The Week view SHALL start on the user's preferred first day of the week (OpenSpec `date-time-preferences`), and grid hours and block times SHALL follow the user's time format.

#### Scenario: Week starts on the preferred day
- **WHEN** the first day of the week is `sun`, today is Wednesday 2026-10-14 and the user presses `g w`
- **THEN** the week shown runs from Sunday 2026-10-11 to Saturday 2026-10-17

#### Scenario: Grid hours in 12-hour format
- **WHEN** the time format is `12h`
- **THEN** the grid's hour labels read `9 AM`, `10 AM` and so on, and moving a block still sets the same stored `HH:MM` due time

### Requirement: Place and resize blocks
Dragging a task from the unscheduled lane, from any list or from an existing block onto a grid slot SHALL set its due date and time to that slot, keeping its estimate; dragging a block's lower edge SHALL set its estimate in 15-minute steps; dragging a block's upper edge SHALL set its due time in 15-minute steps and its estimate to the time left until the block's unchanged end (at least 15 minutes; a block without an estimate counts as its drawn 30 minutes), as one change offered with Undo. The upper and lower edges SHALL take the same hit size, with the mouse and with a long press on touch, in Day and Week. Dropping on the unscheduled lane SHALL keep the date and clear the time. Each action SHALL be an ordinary field edit: applied locally first, queued offline, converging by last-writer-wins. A time fixed to a zone SHALL stay fixed to that zone. Events of subscribed calendars stay read-only.

#### Scenario: Drop on a slot
- **WHEN** the user drags a task onto Tuesday 14:30
- **THEN** the task's due becomes Tuesday at 14:30 immediately and the block appears there

#### Scenario: Resize
- **WHEN** the user drags the bottom edge of a 30-minute block down two rows
- **THEN** the estimate becomes 60 minutes

#### Scenario: Two devices move the same block
- **WHEN** device A moves a task to 09:00 and device B moves it to 11:00, both offline, and both sync
- **THEN** every device shows the task at the time written with the greater timestamp

#### Scenario: Start earlier from the upper edge
- **WHEN** the user drags the top edge of a 10:00 block with a 60-minute estimate up to 09:30
- **THEN** the task is due at 09:30 with a 90-minute estimate, the block still ends at 11:00, and one Undo puts back both

#### Scenario: Start later, never shorter than a slot
- **WHEN** the user drags the top edge of a 10:00 block without an estimate down past its end
- **THEN** the task is due at 10:15 with a 15-minute estimate

#### Scenario: Move keeps the length
- **WHEN** the user drags the middle of a 10:00 block with a 60-minute estimate to 13:00
- **THEN** the task is due at 13:00 and its estimate is still 60 minutes

### Requirement: Keyboard equivalent for every placement
With a block or lane task selected, arrow keys SHALL move it by 15 minutes or one day, `Shift` with up and down SHALL change the estimate by 15 minutes, `Alt`+`Shift` with up and down SHALL move the start by 15 minutes keeping the end, Enter SHALL open the detail panel, and a shortcut SHALL send a selected list task to the Day view's placement mode. No placement SHALL require a pointer.

#### Scenario: Move with arrows
- **WHEN** a block at 09:00 is selected and the user presses the down arrow twice
- **THEN** the task is due at 09:30

#### Scenario: Schedule from a list
- **WHEN** a task is selected in Today and the user presses `s`
- **THEN** the Day view opens with that task in placement mode, arrows pick a slot and Enter confirms

#### Scenario: Start earlier with the keyboard
- **WHEN** a 10:00 block with a 60-minute estimate is selected and the user presses `Alt`+`Shift`+up
- **THEN** the task is due at 09:45 with a 75-minute estimate

### Requirement: Overlap and capacity
Blocks that overlap in time SHALL be laid out side by side without hiding each other and SHALL carry an overlap marker. The Day view's day head SHALL show the sum of estimates of its open timed and untimed tasks against a configurable day length (default 8 hours) and SHALL mark the day when the sum exceeds it. The Week's day heads, in the grid and in the phone's agenda, SHALL show the same capacity line beside the day's name, from the same sum, on days where it is above zero; the grid SHALL hide it where the column is too narrow for both. A Week day over capacity SHALL also be marked by a quiet tint of its head (danger over by tasks, warning over with meetings) with the state in its accessible text. The capacity line SHALL be set in the muted text tone with tabular figures of the interface typeface, and SHALL turn to the danger tone with the over-capacity text when the day is over capacity; it SHALL never use a monospace face. Blocks of subscribed calendar events (OpenSpec `calendar-feeds`) SHALL take part in the side-by-side layout and the marker, and SHALL NOT count toward the sum unless the device's "Count meetings in capacity" option (see "Grid preferences") is on. With the option on, the sum SHALL add the day's event minutes as defined by OpenSpec `planner-view` "Event minutes in the capacity" (busy timed occurrences of enabled calendars shown on this device, overlaps counted once, all-day and free events left out), the tooltip SHALL name both parts ("4h 15m of tasks, 2h 30m in meetings"), and a day whose tasks alone fit but whose tasks plus event minutes exceed the day length SHALL be marked in the warning tone with the text "Over with meetings", while a day whose tasks alone exceed it keeps the danger tone. Both marks SHALL be in the line's accessible name, never shown by colour alone. Events hidden on the device are neither drawn nor counted. Nothing is written by the option or the sum; it is computed on the device from local data and works offline.

#### Scenario: The Week names its days
- **WHEN** Friday's open tasks total 3h 45m and the day length is 8 hours
- **THEN** Friday's head in the Week shows `3h 45m / 8h` beside the day name where the column has room

#### Scenario: An overfull day in the Week
- **WHEN** Thursday holds 9 hours of estimates with an 8-hour day length
- **THEN** Thursday's head in the Week is tinted in the danger tone, and a screen reader hears "over capacity" with the day

#### Scenario: Two tasks at the same time
- **WHEN** two tasks are due today at 10:00
- **THEN** both blocks are visible side by side with the overlap marker

#### Scenario: Over capacity
- **WHEN** today's open tasks total 9 hours of estimates with an 8-hour day length
- **THEN** the day header shows `9h / 8h` in the danger tone, marked as over capacity

#### Scenario: Capacity line at rest
- **WHEN** today's open tasks total 2 hours of estimates with an 8-hour day length
- **THEN** the day header shows `2h / 8h` in the muted tone with tabular figures, so the figures of neighbouring days line up

#### Scenario: Task during a meeting
- **WHEN** a subscribed calendar has a meeting 10:00 to 11:00 and a 30-minute task is due today at 10:00
- **THEN** the task block and the event block are drawn side by side with the overlap marker, and the day header counts only the task's 30 minutes

#### Scenario: Calendars hidden
- **WHEN** the user hides calendars on this device
- **THEN** task blocks are laid out as if no events existed and the header is unchanged

#### Scenario: Meetings counted
- **WHEN** "Count meetings in capacity" is on, today's open tasks total 4h 15m, busy meetings run 09:00 to 10:30 and 14:00 to 15:00, and the day length is 8 hours
- **THEN** the day header reads `6h 45m / 8h` in the muted tone and its tooltip reads "4h 15m of tasks, 2h 30m in meetings"

#### Scenario: Over only with meetings
- **WHEN** the option is on, today's tasks total 6 hours and busy meetings total 3 hours with an 8-hour day length
- **THEN** the header shows `9h / 8h` in the warning tone with "Over with meetings", and a screen reader announces "over with meetings"

#### Scenario: Over with tasks alone
- **WHEN** the option is on, today's tasks total 9 hours and meetings 1 hour with an 8-hour day length
- **THEN** the header shows `10h / 8h` in the danger tone marked as over capacity

#### Scenario: Free and all-day events do not count
- **WHEN** the option is on and today holds a free (transparent) 10:00 to 12:00 event and an all-day "Offsite" event
- **THEN** neither adds to the sum, and the header equals the tasks' estimates

#### Scenario: Option on, calendars hidden
- **WHEN** the option is on and the user turns the toolbar's "Calendars" toggle off
- **THEN** no event is drawn or counted and the header shows the tasks' sum only

#### Scenario: Offline outside the cache
- **WHEN** the option is on, the device is offline and the Week shows a day outside the device's event cache
- **THEN** that day counts no event minutes and its tooltip says calendars are unavailable offline for that day

### Requirement: Duration filter
Inbox, Today, Upcoming and project views SHALL offer a duration filter with "Quick wins" (15 minutes or less), "Under 30 min", "Over 1 h" and "Unestimated" as quick filters of the Filter action in the page header (OpenSpec `filter-queries`, "Quick filters menu"), each one line without a description. The options SHALL not be shown while no filter is active; an active filter SHALL be one chip in the header with a clear control. The filter SHALL apply to the local data, persist per device across reloads, and use one duration predicate that later filter features can reuse.

#### Scenario: Quick wins
- **WHEN** the user opens Filter in Today's page header and turns on "Quick wins"
- **THEN** only open tasks with an estimate of 15 minutes or less remain, and a "Quick wins" chip with a clear control is shown in the header

#### Scenario: No filter, no chips
- **WHEN** no duration filter is active in the Inbox
- **THEN** no filter options are rendered above the list

#### Scenario: Filter persists offline
- **WHEN** the device is offline, a filter is active and the page is reloaded
- **THEN** the same filter is still active

### Requirement: Grid preferences
Start hour, end hour, day length and "Count meetings in capacity" SHALL be per-device preferences editable in Settings › Calendar, with defaults that need no setup (the option off), and SHALL not be synced. The height of an hour in the Day and Week grid SHALL be a per-device preference too, set by zooming the grid (see "Zoom the time grid"), 48 px by default. The option SHALL be shown only while the device knows at least one subscribed or connected calendar; a stored value SHALL be kept while it is hidden. A missing or invalid stored value SHALL read as its default.

#### Scenario: Change day length
- **WHEN** the user sets the day length to 6 hours in Settings
- **THEN** capacity markers on this device use 6 hours and other devices are unaffected

#### Scenario: Turn meetings on for this device
- **WHEN** the user turns on "Count meetings in capacity" on the laptop
- **THEN** the laptop's Day, Week and Month count busy event minutes and the phone's do not

#### Scenario: No calendar, no option
- **WHEN** the device knows no subscribed or connected calendar
- **THEN** Settings › Calendar shows no "Count meetings in capacity" row and capacity counts tasks only

### Requirement: Short blocks never cover each other
Every block on the Day and Week grids, task or event, SHALL be drawn at least tall enough for one line of its title, and blocks whose drawn boxes would overlap SHALL be laid out side by side like blocks that overlap in time, so no block hides another. The overlap marker SHALL appear only on blocks whose times overlap. A taller task block SHALL show as many lines of its title as its height holds, then an ellipsis, and a slot's block SHALL keep its name's room before its count, cutting the count first.

#### Scenario: Short tasks close together
- **WHEN** a day has tasks at 13:30 for 15 minutes, 13:45 for 5 minutes, 13:50 for 10 minutes and 14:00 for 15 minutes
- **THEN** each block shows its title, the blocks sit in columns where they would otherwise cover each other, and none of them carries the overlap marker

#### Scenario: A long title in a tall block
- **WHEN** a 90-minute task "Plan the team offsite with the whole group" is in the Week's Friday column
- **THEN** its block shows the title on as many lines as fit above its time line, ending with an ellipsis only when the title does not fit

#### Scenario: A slot keeps its name
- **WHEN** a 45-minute slot "Admin" without tasks is in a Week column
- **THEN** its block reads "Admin" in full, and its count is cut before the name

#### Scenario: Long blocks keep the full width
- **WHEN** a day has a one-hour task at 10:00 and a 90-minute task at 11:00
- **THEN** both are drawn across the full column width, one under the other

### Requirement: Missed blocks and where to re-plan
A missed block SHALL be an open, not deleted task due on the logical today with a time, whose block end (its due time plus its estimate, or plus the 30-minute default) is at or before now. Tasks the user may not edit, tasks of a shared project assigned to another member, the task with the user's running time entry and tasks of archived projects SHALL never count as missed. While today is shown in Day or Week and at least one missed block exists, the header's lead line SHALL read "<n> blocks behind · Re-plan", and the calendar's overflow menu, Today's overflow menu and the command palette SHALL offer "Re-plan the rest of the day"; from Today it SHALL open the Day view of today with the preview open. Without a missed block none of these SHALL be shown or enabled. No shortcut SHALL be added.

#### Scenario: Behind at half past one
- **WHEN** it is 13:30 and today has open tasks at 09:00 (60 min), 10:30 (30 min) and 11:00 (unestimated), and one at 13:00 (60 min)
- **THEN** the Day header reads "3 blocks behind · Re-plan", and the 13:00 task is not counted because it is in progress

#### Scenario: Nothing behind
- **WHEN** every timed task of today ends after now or is completed
- **THEN** no Re-plan entry is shown in the header, the menus or the palette

#### Scenario: Viewer of a shared project
- **WHEN** a missed 09:00 task belongs to a shared project where the user is a viewer
- **THEN** it is not counted and never moved

#### Scenario: From Today
- **WHEN** the user opens Today's overflow menu at 14:00 with two missed blocks and chooses "Re-plan the rest of the day"
- **THEN** the Day view of today opens with the preview showing both moves

### Requirement: Re-plan packs missed blocks deterministically
Re-plan SHALL compute a proposal on the device: starting at now rounded up to the next 15 minutes and ending at the device's grid end hour on the logical today, it SHALL place the missed blocks, sorted by original due time, then priority, then task id, each into the first free interval on a 15-minute mark that holds its whole length (its estimate, or 30 minutes). Other open timed task blocks of today and busy timed events of enabled subscriptions shown on this device SHALL be busy; free events, all-day events and calendar frames SHALL NOT be. A block that finds no interval SHALL be listed as not fitting. The same tasks, events, preferences and clock SHALL give the same proposal on every device. Offline, the proposal SHALL use local tasks and the device's cached events, and for a day outside the cache SHALL pack around tasks only and say that calendars are unavailable offline.

#### Scenario: Around a meeting
- **WHEN** it is 13:20, missed blocks are A at 09:00 (60 min) and B at 10:00 (30 min), a busy event runs 13:30 to 14:30, and the grid ends at 22:00
- **THEN** A is proposed at 14:30 and B at 15:30, because 13:30 is the next mark and the meeting fills 13:30 to 14:30

#### Scenario: Order kept, small tasks not jumped ahead
- **WHEN** missed blocks are A at 09:00 (90 min, priority 4) and B at 10:00 (15 min, priority 1), and the free time is 15:00 to 15:30 and 16:00 to 22:00
- **THEN** A is proposed at 16:00 and B at 15:00, because A goes first and takes the first interval that holds it, and B then takes the earlier hole

#### Scenario: Does not fit
- **WHEN** it is 21:10, the grid ends at 22:00 and three 30-minute blocks are missed
- **THEN** the first is proposed at 21:15, and the other two are listed as not fitting

#### Scenario: After the grid end
- **WHEN** it is 23:00 and the grid ends at 22:00
- **THEN** every missed block is listed as not fitting and nothing is proposed to move today

#### Scenario: Calendars hidden
- **WHEN** the device's Calendars toggle is off and a busy event runs 15:00 to 16:00
- **THEN** the packer treats 15:00 to 16:00 as free, as the grid shows it

#### Scenario: Offline beyond the cache
- **WHEN** the device is offline and today lies outside its cached event window
- **THEN** the proposal packs around tasks only and the preview says calendars are unavailable offline

### Requirement: Re-plan is a preview first
The proposal SHALL be shown before anything is written. Where the page header has its own row (from 768 px), Day and Week SHALL draw each move as a ghost block at its new place and the original block in the faint tone, and the header's lead line SHALL become a bar with the count ("4 tasks move · 1 doesn't fit"), the choice for the tasks that do not fit (Leave them, the default, or Move to tomorrow), Apply and Cancel. Below 768 px, where the lead line moves into the shell's bar, the same SHALL be a bottom sheet listing each move as "<old time> → <new time> <title>". Enter in the bar SHALL apply and Escape SHALL cancel; dragging and placement keys SHALL be paused on the grid while the preview is open. When local data that feeds the proposal changes, or the next 15-minute mark passes, the proposal SHALL be recomputed; when nothing is missed any more the preview SHALL close with "Nothing to re-plan". A move to tomorrow that falls after the task's deadline SHALL carry the warning "After its deadline". Cancel SHALL write nothing.

#### Scenario: Cancel writes nothing
- **WHEN** the user opens the preview and presses Escape
- **THEN** no operation is written, the ghosts disappear and the blocks are where they were

#### Scenario: Another device completes a task meanwhile
- **WHEN** the preview shows three moves and another device's completion of one of them arrives by sync
- **THEN** the preview shows two moves without being reopened

#### Scenario: Phone
- **WHEN** the user taps Re-plan on a 390 px screen
- **THEN** a bottom sheet lists "09:00 → 14:30 Write report" style rows, the unfit choice, Apply and Cancel, each target at least 48 px, and the grid shows no ghosts

#### Scenario: Deadline warning
- **WHEN** a task that does not fit has its deadline today and the user chooses Move to tomorrow
- **THEN** its row shows "After its deadline" before Apply

### Requirement: Applying a re-plan is one batch with one Undo
Apply SHALL write every move, and with Move to tomorrow every unfit task's due date set to the next logical day with the same time, as one batch of ordinary `due` edits through the operation log: applied locally first, queued offline, converging per field by last-writer-wins, with no other field written. A time fixed to a zone SHALL stay fixed to that zone, the new wall time converted as a drag converts it. Right before writing, a task that is no longer open, no longer editable or whose due changed since the preview SHALL be skipped, and the confirmation SHALL say how many were skipped. The confirmation SHALL offer one Undo that restores every due value the batch changed. Nothing SHALL be moved without Apply.

#### Scenario: Apply and undo
- **WHEN** the user applies a preview of four moves and then presses Undo in the toast
- **THEN** all four tasks are back at their morning times as one step, on this device at once and on other devices after sync

#### Scenario: Offline apply
- **WHEN** the device is offline and the user applies three moves
- **THEN** the grid shows the new times at once, and the edits are uploaded on the next successful sync

#### Scenario: Concurrent move on another device
- **WHEN** after this device applies the re-plan, another device that was offline had moved one of the same tasks to 18:00 at a later time, and both sync
- **THEN** every device shows that task at 18:00 and the others at their re-planned times

#### Scenario: Changed meanwhile
- **WHEN** a task's due changed on another device between the preview and Apply
- **THEN** that task is skipped and the toast reads "3 moved · 1 changed meanwhile"

#### Scenario: Zone kept
- **WHEN** a missed task is due 09:00 fixed to `America/New_York`, viewed from Berlin, and is proposed at 16:00 Berlin time
- **THEN** after Apply it is due 10:00 `America/New_York` and still fixed to that zone

#### Scenario: Encrypted account
- **WHEN** the account is end-to-end encrypted and the user applies a re-plan
- **THEN** the same due operations are written as on any account, and no content is read or changed

### Requirement: Add with the pointer in Day and Week
A double-click on an empty part of the Day or Week grid (no block, event, deadline chip or frame title under the pointer) SHALL open the add dialog with that date and the slot's 15-minute start, and a double-click in a day's unscheduled lane SHALL open it with the date only. A right-click on the same places, or a long press of 500 ms on touch, SHALL open a menu at that place with Add task here… and the entries other calendar features add there. A fine pointer SHALL see a faint highlight of the 15-minute slot under it. `q` in Day and Week SHALL open the same dialog for the focused day without a time, so no addition needs a pointer. The task SHALL be created locally with no network round trip and synced like any new task.

#### Scenario: Double-click a slot
- **WHEN** the user double-clicks Tuesday 14:30 in the Week, types "Call the bank" and presses Enter
- **THEN** a task "Call the bank" due Tuesday at 14:30 appears as a block there at once

#### Scenario: Context menu
- **WHEN** the user right-clicks Wednesday 09:00
- **THEN** a menu opens at the pointer with Add task here…, and choosing it opens the dialog with Wednesday 09:00

#### Scenario: Long press on a phone
- **WHEN** on a touch screen the user long-presses an empty slot of the Day view
- **THEN** the same menu opens as a bottom sheet, while a long press on a task block keeps its existing behaviour

#### Scenario: Keyboard
- **WHEN** a Week is shown with a block on Thursday selected and the user presses `q`
- **THEN** the add dialog opens for Thursday without a time, and a typed "at 4pm" sets 16:00

#### Scenario: Offline
- **WHEN** the device is offline and the user double-clicks a slot and adds a task
- **THEN** the block appears at once and the task is uploaded on the next sync

### Requirement: Colour by
The Calendar's overflow menu SHALL offer Colour by with Project (default), Label and Priority, applying to Day, Week, Month and Plan, stored per device and never synced. With Project, a habit that has its own colour SHALL take that colour, in its block and its projections, and otherwise its project's hue. With Label, a task SHALL take the hue of the first of its labels, in the user's label order, whose colour is not the default grey, else the neutral hue; with Priority, priorities 1 to 3 SHALL take the priority hues and priority 4 the neutral hue. The fill, edge, contrast, dimming and selection rules of task blocks SHALL apply unchanged to the chosen hue. Event blocks and frame bands SHALL keep their own look. A missing or unknown stored value SHALL read as Project.

#### Scenario: Colour by label
- **WHEN** the user chooses Colour by Label and a task carries "errand" (orange) and "call" (blue), with "call" first in the label order
- **THEN** its block is drawn in the blue hue, and a task without labels in the neutral hue

#### Scenario: Colour by priority
- **WHEN** the user chooses Colour by Priority
- **THEN** priority 1 blocks take the priority-1 hue and priority 4 blocks the neutral hue, each with a 3:1 edge against the grid in light and dark

#### Scenario: Per device
- **WHEN** the laptop colours by label
- **THEN** the phone's calendar still colours by project

#### Scenario: A habit in its own colour
- **WHEN** the habit "Stretch" in the project "Home" (green) has the colour violet and the Calendar colours by project
- **THEN** its block and its projected days are drawn in the violet hue, while the other tasks of "Home" stay green

### Requirement: Calendar layout of a project
A project's layout switch SHALL offer Calendar after Timeline, showing the Calendar in its last used mode (Day, Week, Month or Plan) narrowed to the project's open tasks and those of its sub-projects, inside the project page, with the planning list opening on the project as its source. The narrowing SHALL combine with an active calendar filter and SHALL not be shown as a chip. `v` SHALL cycle List, Board, Timeline and Calendar. The layout choice SHALL be stored per device like the other layouts, an older device reading it as List. The view SHALL render from local data and work offline.

#### Scenario: A project's week
- **WHEN** the user switches the project "Home" to Calendar while the last Calendar mode was Week
- **THEN** the project page shows this week with only the tasks of "Home" and its sub-projects as blocks, and events of subscribed calendars as usual

#### Scenario: Cycle with v
- **WHEN** a project shows its Timeline and the user presses `v`
- **THEN** the project shows its Calendar, and pressing `v` again shows its List

#### Scenario: Older device
- **WHEN** a device without this change opens a project stored with the Calendar layout
- **THEN** it shows the project's List

### Requirement: Optional completed tasks in the Calendar
The Calendar SHALL have a keyboard-accessible Show completed tasks toggle control in its existing header actions (a button on wide screens, a checked item in More actions on smaller screens), off by default, shared by Day, Week, Month and Plan. Its label SHALL remain Show completed tasks in both states; the pressed or checked state SHALL communicate whether completed tasks are shown. The choice SHALL be remembered only on this device across navigation and reloads and SHALL work offline. Enabling it SHALL include live completed tasks on their due date and time in the viewer's zone, with a struck-through title and an accessible completed status in blocks, lanes, overflow lists and phone agendas. Deleted tasks, undated tasks and tasks in archived projects SHALL stay excluded. Completed tasks SHALL NOT count towards remaining planned capacity, unestimated work or recurring projection sources. Completed tasks in standalone rows and blocks SHALL remain selectable and openable, but calendar drag, resize, placement and completion shortcuts SHALL NOT change them. The control SHALL apply to standalone calendar task rows and blocks; a slot SHALL retain its own checklist, checked rows, counts and container actions as specified by calendar-slots. Completion SHALL NOT change edit permissions or cause a task to be announced as read-only; that wording SHALL reflect project permissions. Changing visibility SHALL NOT create task operations; task completion and reopening SHALL continue through the ordinary op log, and devices with identical task rows and the same visibility choice SHALL show the same tasks after sync.

#### Scenario: Default calendar
- **WHEN** the user opens a calendar mode without a saved visibility choice
- **THEN** the Show completed tasks button is not pressed and only open dated tasks appear as standalone rows or blocks

#### Scenario: Toggle once for all modes, offline
- **WHEN** the user enables Show completed tasks offline, switches through Day, Week, Month and Plan, and reloads
- **THEN** the button stays pressed and each mode includes completed dated tasks without a network request or task operation

#### Scenario: Scheduled date rather than completion date
- **WHEN** a task due yesterday at 09:00 was completed today and Show completed tasks is on
- **THEN** it appears yesterday at 09:00 with a struck-through title and a completed status

#### Scenario: Inspect completed work without rescheduling it
- **WHEN** the user selects a completed task with Show completed tasks on and tries calendar arrows, resize, placement or the completion shortcut
- **THEN** its due date, estimate and completion stay unchanged and no task operation is queued, while Enter still opens its details

#### Scenario: Hide completed work again
- **WHEN** the user turns Show completed tasks off
- **THEN** standalone completed task rows disappear immediately from all calendar modes and their overflow counts without changing the task data or the remaining planned capacity

#### Scenario: Completion received from another device
- **WHEN** a completion or reopening operation arrives from another device
- **THEN** the task's visibility and title update from the converged local row according to this device's visibility choice

#### Scenario: Completed work with counted meetings
- **WHEN** Count meetings in capacity is on, a day has 1 hour of open task estimates, 3 hours of completed task estimates and 2 hours of busy meetings, and the user toggles Show completed tasks
- **THEN** Day, Week and Month keep the total at `3h / 8h`, with the completed tasks visible only when Show completed tasks is on

#### Scenario: Stable visibility label
- **WHEN** the user enables or disables completed tasks with the button or checked menu item
- **THEN** the label stays Show completed tasks, and the pressed or checked state is true only while completed tasks are shown

#### Scenario: Completion does not remove edit permissions
- **WHEN** a user who may edit a task shows its completed row in Month or Plan
- **THEN** its completed status is announced without read-only wording, calendar scheduling stays disabled, and opening details retains the ability to edit or reopen it

#### Scenario: A shared-project viewer stays read-only
- **WHEN** a viewer of a shared project shows a completed task in Month or Plan
- **THEN** the row announces both its completed status and its actual read-only permissions

#### Scenario: Re-plan ignores visible completed work
- **WHEN** Show completed tasks is on and a day has one missed open block and one completed block
- **THEN** Re-plan counts and moves only the open task, while the completed task stays unchanged

#### Scenario: Slot checklist stays independent
- **WHEN** the user toggles Show completed tasks with one open and one completed task held in a slot and another completed task outside it
- **THEN** the slot keeps its checklist, checked status and capacity in both states, only the standalone completed task appears or disappears, and slot movement and resizing remain available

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

### Requirement: Tap to place from the planning list
Where the panel slot covers the calendar (below 1024 px), tapping a task in the planning list in the Day, or in the Week while it shows its grid, SHALL start the same placement as `s`, close the list without changing whether it is remembered open, and show a bar at the bottom of the calendar with the task's title and Cancel, announced as a status. A tap on an empty time of a day column SHALL then place the task at that quarter hour as one undoable change, and the list SHALL open again with focus on the next task. Cancel or Escape SHALL end the placement without a change and open the list again with focus on that task. The keys of the placement SHALL keep working during it. From 1024 px a tap on a list task SHALL behave as before.

#### Scenario: Plan a task with two taps on a phone
- **WHEN** on a 390 px screen the user opens Plan from a list in the Day, taps "Call the plumber" and then taps 14:30 in the day
- **THEN** the task is due today at 14:30 with Undo offered, and the planning list is open again

#### Scenario: Cancel a tap placement
- **WHEN** the user taps a task in the planning list on a phone and then Cancel
- **THEN** nothing changes and the planning list is open again with focus on that task

#### Scenario: A tap on a block does not place
- **WHEN** during a tap placement the user taps an existing event in the day
- **THEN** the task is not placed and the bar stays

#### Scenario: Wide screens keep drag and drop
- **WHEN** on a 1280 px screen the user taps a task in the planning list
- **THEN** no placement starts and dragging it onto a time still plans it

### Requirement: A second tap opens a calendar task
On a touch screen, a second tap on the same task in the calendar (a Day or Week block, a lane or overflow row, Week's agenda or a Month row) within 350 ms of the first SHALL open the task as a double-click does; the first tap SHALL select it as before. A tap on another task, or a second tap later than that, SHALL only select. Mouse and pen clicks SHALL be unchanged.

#### Scenario: Double-tap a block
- **WHEN** the user taps a task's block in Week on a phone and taps it again at once
- **THEN** the task opens

#### Scenario: Slow taps
- **WHEN** the second tap comes a second after the first
- **THEN** the task stays selected and does not open

### Requirement: Zoom the time grid
In Day and Week, wherever the time grid is shown, holding Ctrl (⌘ on a Mac) while scrolling over the grid SHALL make an hour taller or shorter instead of zooming the page, and a trackpad pinch over the grid and a two-finger pinch on a touch screen SHALL do the same; a scroll without the key and a one-finger pan SHALL scroll as before. The time under the pointer, or between the fingers, SHALL stay in place while zooming. An hour SHALL be between 24 px and 192 px tall. The grid's ⋯ menu SHALL offer **Zoom in** and **Zoom out**, which zoom about the middle of the view, stay open to be pressed again, and are disabled at the bounds. Blocks, slots, frames, the hour labels, adding with the pointer, dragging and resizing SHALL follow the zoom. The height SHALL be kept on this device across reloads (see "Grid preferences") and SHALL NOT be synced or written to the op log, so zooming works offline and other devices keep their own.

#### Scenario: Zoom with the wheel
- **WHEN** the user holds Ctrl and scrolls up over the Day grid with the pointer at 14:00
- **THEN** hours grow taller, 14:00 stays under the pointer, and the rest of the page keeps its size

#### Scenario: Pinch on a phone
- **WHEN** the user spreads two fingers on the Day grid on a phone
- **THEN** hours grow taller about the point between the fingers, up to 192 px an hour

#### Scenario: Without a gesture
- **WHEN** a keyboard user opens the ⋯ menu of the Week grid and activates Zoom out twice
- **THEN** hours get shorter twice, and Zoom out is disabled once an hour is 24 px

#### Scenario: Per device
- **WHEN** the user zooms the grid on the laptop and reloads, then opens Day on the phone
- **THEN** the laptop keeps its zoom and the phone shows its own

### Requirement: The ghost of a drag names its times
While a task, a slot or an event is dragged, resized or placed on the Day or Week grid, its dashed ghost SHALL read its start and end time first and, for a resize, the length it would take, then as many lines of its title as fit under them, ending with an ellipsis when the title does not fit; nothing SHALL be drawn outside the ghost, so a long title never hides the times. A ghost too short for the times and one title line SHALL read its start time and its title on one line. The ghost writes nothing: what a drop writes is unchanged, offline and on sync.

#### Scenario: Resize a task with a long title
- **WHEN** the user drags the lower edge of the 09:00 block "Prepare the quarterly report for the whole team" until it would end at 10:30
- **THEN** the ghost reads "09:00–10:30 1h 30m" on its first line and the title on the lines under it, cut with an ellipsis where it does not fit

#### Scenario: Move a block
- **WHEN** the user drags a one-hour block to 14:00
- **THEN** the ghost reads "14:00–15:00" and the title, without a length

### Requirement: Planning list width
From 1024 px the planning list's left edge SHALL be a resize handle that works as the docked task's ("Panel width and expansion" in `app-shell`): dragging changes the width, ← and → change it by 16 px (64 px with Shift), and Home or a double click restore the default. The handle SHALL be a focusable separator named "Resize the planning list". The width SHALL be kept on the device apart from the task panel's width and SHALL never be synced. It SHALL stay between 22 rem and the window's width less 38 rem (at most 64 rem). Below 1024 px the list keeps its sheet and has no handle.

#### Scenario: Widen the planning list
- **WHEN** the user drags the planning list's left edge 100 px to the left on a 1600 px wide screen, then reloads the Calendar
- **THEN** the list is 100 px wider, and after the reload it keeps that width while a docked task keeps its own

#### Scenario: No handle on a narrow window
- **WHEN** the user opens the planning list on a 900 px wide window
- **THEN** the list opens as a sheet without a resize handle

### Requirement: Planning list keeps a project's shape
When the planning list's source is a project, it SHALL show the project's unplaced tasks under the project's live section headings in section order, tasks without a section first and without a heading, each heading with its count and total estimate. A subtask SHALL be indented under its parent in the project's order. Tasks of an archived section SHALL be left out, a task of a deleted section SHALL count as without a section, and a section with no task to plan SHALL not show. When the source is a saved view that groups into two or more groups, the list SHALL keep the view's groups. Lists and labels SHALL stay one flat list.

#### Scenario: Sections and subtasks
- **WHEN** the user plans from "Home renovation", which has the sections "Planning" and "Waiting" and a task "Kitchen cabinets" with the subtask "Order the hinges"
- **THEN** "Kitchen cabinets" shows first with "Order the hinges" indented under it, then "Planning" and "Waiting" with their tasks and counts

#### Scenario: Archived section
- **WHEN** the project's "Someday" section is archived
- **THEN** none of its tasks show in the planning list

### Requirement: Several time blocks for one task
A task SHALL have an additive `time_blocks` field: an array of at most 20 entries `{date: "YYYY-MM-DD", time: "HH:MM", minutes: n}` with an existing date, a wall time from 00:00 to 23:59 and a whole number of minutes from 1 to 1440, default empty. With a due time, the task's blocks SHALL be the one at its due time with its estimate and one per entry, each drawn on its own day in Day and Week in the task's hue with its completion circle, and, when there is more than one, labelled with its place among them in time order ("2 of 3"). An entry identical to the due block SHALL be drawn once. Each block SHALL count toward the capacity of its own day. A task with no entries SHALL behave exactly as before. The field SHALL be written through the operation log as one whole value, applied locally first, queued offline and converging by last-writer-wins; a malformed value SHALL be rejected as invalid and leave the field unchanged. A client that does not know the field SHALL keep and forward it.

#### Scenario: Three blocks in a week
- **WHEN** "Proofread the manuscript" is due Friday at 13:00 with 180 minutes and lists Monday and Wednesday at 09:00 for 180 minutes
- **THEN** the Week shows three blocks of the task, labelled "1 of 3" on Monday, "2 of 3" on Wednesday and "3 of 3" on Friday, and each of those days counts 3 hours of capacity for it

#### Scenario: Invalid blocks
- **WHEN** a client writes an entry with 0 minutes, a time of 24:00, an unknown member or a 21st entry
- **THEN** the write is rejected as invalid and the task's blocks are unchanged

#### Scenario: Offline and two devices
- **WHEN** device A adds a block while device B moves another block of the same task, both offline, and both sync
- **THEN** every device shows the same blocks: those written with the greater timestamp

### Requirement: Adding and changing blocks
In Day and Week, dragging a task's block with `Alt` (Option) held SHALL add a block of the same length at the drop place instead of moving it; a plain drag SHALL move only the dragged block, and its edges SHALL change only that block, as for a single block. The task panel SHALL offer, for an open task with a due time that neither repeats nor has a time zone, **Add a block**, which adds a block on the next day at the same time and length as the last block; with more than one block the panel SHALL list them in time order with their total ("9 h"), each with a date, a start and a length that can be changed from the keyboard and a remove button. After any of these changes the latest block SHALL be the task's due date, time and estimate and the others SHALL be its entries, written in one batch with one Undo. Removing a block until one is left SHALL leave a task with one block, as before.

#### Scenario: Add with Alt
- **WHEN** the user holds Alt and drags Monday's 09:00 block of a task with a 180-minute estimate onto Wednesday 09:00
- **THEN** the task has blocks on Monday and Wednesday at 09:00, its due is Wednesday at 09:00 with 180 minutes, and one Undo removes the new block

#### Scenario: Move one block
- **WHEN** a task has blocks on Monday and Wednesday at 09:00 and the user drags Monday's block to Tuesday at 14:00 without Alt
- **THEN** the blocks are Tuesday 14:00 and Wednesday 09:00, and nothing else of the task changes

#### Scenario: From the keyboard
- **WHEN** the panel of a task due Monday at 09:00 for 60 minutes is open and the user activates Add a block, then changes the new block's start to 10:00
- **THEN** the task has blocks on Monday at 09:00 and Tuesday at 10:00 of 60 minutes, and the panel shows "2 h"

#### Scenario: Not offered on a repeating task
- **WHEN** the panel of a task that repeats every week is open
- **THEN** it offers no Add a block

### Requirement: Blocks when a task is completed
A block whose time passes SHALL NOT complete its task, nor change it. Completing a task SHALL remove, in the same batch, the entries whose start is after the moment of completion; entries that have started SHALL stay and be drawn as past while completed tasks are shown. Undo of the completion SHALL restore the removed entries.

#### Scenario: Done early
- **WHEN** a task has blocks on Monday, Wednesday and Friday at 09:00 and the user completes it on Wednesday at 12:30
- **THEN** Monday's and Wednesday's blocks stay as the record and Friday's is removed

### Requirement: Where a task to plan comes from
Each task in the planning list SHALL show, under its title and muted, where it comes from: its project, with the projects above it ("Homelab › Backups"), unless the chosen source is that one project; then its parent task, unless the parent is shown just above it. A task with neither SHALL show nothing more. It SHALL be derived from synced rows on the device, with no write.

#### Scenario: Two subtasks in the Inbox list
- **WHEN** "Set up OIDC" in the project "Homelab" has the undated subtasks "OpenTodo" and "SilverBullet" and the user plans from No date
- **THEN** each reads "Homelab › Set up OIDC" under its title

#### Scenario: Planning from the project itself
- **WHEN** the user plans from "Homelab", where "OpenTodo" is listed indented under "Set up OIDC"
- **THEN** "OpenTodo" shows nothing under its title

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

### Requirement: Day axis follows My day starts at
When `user_prefs.day_start` is greater than `00:00` (`date-time-preferences`), the Day and Week calendar grids SHALL start each day column at `day_start` and end at `day_start` of the next calendar day. Hour labels for `00:00` and later on the next calendar day SHALL carry a `+1` mark. Timed tasks, additional task time blocks, events, slots, and projections starting before `day_start` on the following calendar day SHALL be drawn in the lower portion of the logical day's column, and items ending at or before `day_start` SHALL stay in the previous logical day's column only. Items straddling `day_start` SHALL keep the owning calendar date of each rendered column segment. A task block starting before midnight whose length runs past `24:00` SHALL extend past midnight up to `day_start (+1)` instead of being clipped at `23:59`, and task blocks / drag ghosts whose estimated end runs past `24:00` SHALL label that true end time with `(+1)`. Frame bands crossing `day_start` SHALL draw only the portion falling inside that logical day. Dragging, resizing, dropping, and drag ghosts SHALL map visual rows back to the item's real calendar date and `HH:MM` wall time without shifting stored values. The rotation is a read-time transform: it SHALL work offline, write nothing extra to the op log, and converge identically once devices sync `user_prefs.day_start`.

#### Scenario: Night-owl column shows one unbroken day
- **WHEN** `day_start` is `05:00`, a task is due on 2026-12-20 at `22:15` with a `105`-minute estimate, and another task is due on 2026-12-21 at `01:30`
- **THEN** the `2026-12-20` column starts at `05:00`, labels `00:00` through `04:00` with `+1`, draws the `22:15` block extending to `00:00`, and draws the `01:30` task in the `2026-12-20` column under `01:00 +1`

#### Scenario: Stored dates and times stay unchanged on drag
- **WHEN** `day_start` is `05:00` and the user drags a task onto the `01:30 +1` slot of the `2026-12-20` column
- **THEN** the task is stored with due date `2026-12-21` and due time `01:30`, both online and offline

### Requirement: Grid ends past midnight
When `user_prefs.day_start` is greater than `00:00`, the per-device **Grid ends** preference in Settings › Calendar SHALL allow whole hours past `24:00` up to `24 + floor(day_start / 60)` (at most `30`, i.e., `06:00 (+1)`), labelling hours after `24:00` as `HH:00 (+1)`. While `day_start` is `00:00`, the selector SHALL stop at `24:00`. Stored values above `24` SHALL remain valid up to `30` in `normalizeGridPrefs` and SHALL remain device-local (never synced, working offline). Server-facing assistant working-day requests and free-time reads SHALL clamp `endHour` to `24`.

#### Scenario: Extend Grid ends for a 05:00 day start
- **WHEN** `day_start` is `05:00` and the user opens Settings › Calendar
- **THEN** **Grid ends** offers hours through `05:00 (+1)` (`29`) and saves the chosen value on this device only

#### Scenario: Assistant requests clamp night-owl endHour
- **WHEN** `GridPrefs.endHour` is `27` and an assistant skill reads `workday()`
- **THEN** the returned `workday.endHour` is clamped to `24`

### Requirement: Re-plan uses the logical day
Re-plan SHALL treat the logical day's open timed tasks as `[today >= day_start]` plus `[tomorrow < day_start]` shifted past `24:00` (`DAY_MINUTES + minutes`). Tasks on the previous calendar day before `day_start` SHALL belong to yesterday's logical day and SHALL NOT be treated as missed blocks of today. When **Grid ends** extends past `24:00`, Re-plan SHALL pack missed blocks through that post-midnight horizon, treat tomorrow's early-morning tasks and busy events inside the horizon as obstacles, label post-midnight times with `(+1)` in the preview, and render post-midnight ghost blocks on the corresponding visual row without changing upstream ghost styling. Applying a move to a time at or past `24:00` SHALL write the next calendar date and modulo wall `HH:MM` through the ordinary op log, working offline and converging by last-writer-wins.

#### Scenario: Yesterday's tasks are all excluded from today's Re-plan
- **WHEN** `day_start` is `05:00`, today is `2026-12-21` at `08:45`, and yesterday has incomplete timed tasks at `2026-12-20 21:00`, `2026-12-20 22:30`, and `2026-12-21 01:30`
- **THEN** none of those three tasks is offered as a missed block for Re-plan today

#### Scenario: Post-midnight packing and Apply
- **WHEN** `day_start` is `05:00`, **Grid ends** is `03:00 (+1)`, a missed block from `2026-12-20` is placed at `01:30 (+1)`, and the user chooses Apply
- **THEN** the preview labels the target time `01:30 (+1)` and Apply writes due date `2026-12-21` and due time `01:30` as one undoable op batch

### Requirement: Find a task in the planning list
The planning list SHALL offer a field that, while it holds text, lists the open tasks of every project whose title or description holds every typed word, case and accents aside, instead of the chosen source, at most as many as the list shows. They SHALL be dragged and placed like the list's other tasks. Emptying the field SHALL show the chosen source again.

#### Scenario: A task in another project
- **WHEN** the planning list shows the Inbox and the person types "fence"
- **THEN** it lists "Paint the fence" from the Home project, ready to place
