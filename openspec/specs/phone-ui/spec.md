# phone-ui Specification

## Purpose
Defines the screens a phone shows below 768 px: screens designed for a phone, drawing on the same hooks as the desktop ones, with every function of the web app; what they show beyond the desktop list (Today at a glance, Upcoming's week) and how they look.

## Requirements

### Requirement: Today at a glance
Below 768 px, Today in the phone UI SHALL show up to three tiles under its title and above its list: Done today, a ring of the tasks completed today out of those and the day's open tasks; Up next, the first open task of today at a time still ahead, or when none is, the day's first open task without a time; and Late, the number of tasks from earlier days. Tapping Up next SHALL open that task's page; tapping Late SHALL scroll the list to the Earlier group. A tile with nothing to show SHALL be left out, and on a day with no task and nothing late there SHALL be no tiles. The tiles SHALL count only what Today lists and the tasks completed today, so they agree with the list, also while Done today is hidden. Presentation only: no tile writes anything. The person SHALL be able to hide the tiles on the device with **Cards**, Show or Hide, in Today's Display options below 768 px; Show is the default. While they are hidden, Today SHALL show no tile and the bar SHALL show no ring for them, the Android app's native Today SHALL show no tile, and the rest of Today SHALL be as before. The choice SHALL be stored on the device only, never synced, and SHALL work offline; Reset of the display options SHALL leave it as it is.

#### Scenario: A day in progress
- **WHEN** Today lists three tasks at 11:00, 14:00 and 18:00 and one from yesterday, one task was completed this morning, and it is 12:30
- **THEN** Done today reads 1 of 4 with its ring a quarter full, Up next shows the 14:00 task, and Late reads 1

#### Scenario: The evening
- **WHEN** every timed task of the day is past and one task of the day has no time
- **THEN** Up next shows the task without a time

#### Scenario: Late goes to the late tasks
- **WHEN** the user taps Late
- **THEN** the list scrolls to the Earlier group

#### Scenario: An empty day
- **WHEN** Today has no task and nothing is late
- **THEN** no tile is shown

#### Scenario: Cards hidden
- **WHEN** the person sets Cards to Hide in Today's Display options on a phone
- **THEN** Today shows no Up next, Done today or Late tile and no ring in the bar, its list starts under the title and the briefing, and another device of the person still shows the tiles

### Requirement: Upcoming's week
Below 768 px, Upcoming in the phone UI SHALL show the next seven days, from tomorrow, as a strip of fixed circles under its title, each under its short weekday with one dot when the day has tasks, and the strip SHALL stay at the top, under the bar, while the list scrolls. Tapping a day SHALL mark it in the accent; a day with tasks SHALL scroll the list until that day's group is just under the strip, and a day without SHALL read "Nothing planned" under the strip. Each day's name for assistive technology SHALL start with its visible weekday and date and end with its number of tasks. The counts SHALL be the day groups Upcoming lists. Presentation only; it works offline.

#### Scenario: A busy tomorrow
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day
- **THEN** tomorrow and the third day show a dot, the other five days none, and tapping tomorrow marks it and scrolls to Tomorrow

#### Scenario: Tap a day
- **WHEN** the person scrolls Upcoming and taps Monday in the strip
- **THEN** the strip is still at the top and the list scrolls until Monday's group is just under it

#### Scenario: Nothing planned
- **WHEN** the person taps a day without tasks
- **THEN** the day is marked, "Nothing planned" shows under the strip and the list does not move

### Requirement: The look of the phone lists
Below 768 px every phone list SHALL draw a soft light of the accent behind its title that rises from the canvas under the status bar and fades before the first rows, so no edge shows where the status bar ends, and its bar at the top SHALL be clear until the title has scrolled away and then frosted with its hairline. The native lists of the phone apps SHALL draw the light the same way. A card of phone rows, a tile and the task page's cards and the date sheet's groups SHALL have the phone card radius (16 px). The light SHALL NOT print. Presentation only.

#### Scenario: The title in the light
- **WHEN** Today is open at the top on a phone, in the light or the dark theme
- **THEN** a wash of the accent shows behind the title and is gone before the first group, and the bar at the top has no hairline

#### Scenario: No line under the status bar
- **WHEN** Inbox, Today or Upcoming is open at the top on a phone with a status bar, with OpenTodo's theme or one of the user's own
- **THEN** the colour right under the status bar is the canvas, and the light grows from it behind the title

#### Scenario: Scrolled away
- **WHEN** the user scrolls Today until its title has left the screen
- **THEN** the bar at the top shows the title over a frosted canvas with its hairline, and the rows never show through it

#### Scenario: Fields to add
- **WHEN** a task with only a date and a project is open on a 360 px phone
- **THEN** Start, Deadline, Reminder and the other fields without a value are neither tiles nor rows: they are items of the sheet the Add row opens

### Requirement: A calm Today on a phone
On a phone Today's header SHALL show the menu button and one menu, with the list's display options as an item of that menu that opens them as a sheet; every list with display options SHALL do the same. Today's briefing SHALL leave out the late tasks while the Late card says them, and SHALL show nothing when that was all it had to say. The Earlier group's header SHALL offer one Reschedule control whose choices are Today, Tomorrow, Next week and Pick a date, the same writes with Undo as before. Where Today shows its Done today group, the Done today card SHALL, once a task was completed today, open that group and bring it into view. A task due yesterday SHALL say Yesterday in its row, with its time when it has one.

#### Scenario: Today with only late tasks to mention
- **WHEN** three tasks are late and nothing else stands out, and Today opens on a phone
- **THEN** the Late card shows 3, no briefing line shows, and the header shows the menu button and one menu

#### Scenario: Reschedule the late tasks
- **WHEN** the person taps Reschedule in the Earlier group's header and chooses Today
- **THEN** every task of the group moves to today and a toast offers Undo

#### Scenario: Yesterday's task
- **WHEN** a task was due yesterday at 09:30 and Today opens on a phone
- **THEN** its row says "Yesterday 09:30" in the danger tone

### Requirement: A quieter Today and Upcoming on a phone
On a phone Today SHALL show the Up next card only while it lists two open tasks or more. When Today's briefing says the day is done or clear, Today SHALL NOT also show its empty state. While habits are still to keep, Today SHALL NOT say nothing is due today. Upcoming's briefing SHALL show its lead and what stands out. It SHALL NOT add that every day still has room, nor what tomorrow starts with, which the week strip and the first day's group show.

#### Scenario: One task left today
- **WHEN** Today lists one open task and Today opens on a phone
- **THEN** no Up next card shows, and the Done today card and the task's row do

#### Scenario: The day is done
- **WHEN** the last task of today is completed on a phone
- **THEN** the briefing says the day is done and what tomorrow starts with, and no "Nothing due today" shows under it

#### Scenario: Only habits are due
- **WHEN** Today lists no open task and two habits are still to keep
- **THEN** the Habits card shows and no "Nothing due today" shows

#### Scenario: Upcoming with nothing standing out
- **WHEN** 20 tasks fall in the next seven days, no day is full, and Upcoming opens on a phone
- **THEN** the briefing reads "20 tasks in the next seven days." and nothing more

### Requirement: Phone details that say a thing once
On a phone the date sheet and the quick add's date chips SHALL leave out a quick choice whose day is the same as the day of a choice before it. The subtasks head SHALL show the name and the count on one line, with no progress bar and no percentage. A project's line under its title SHALL name its members' count ("3 members") and SHALL NOT show the person's own role. A row swipe SHALL tick once, where the device can vibrate and haptics are on, each time it reaches the distance at which letting go acts.

#### Scenario: The date sheet on a Sunday
- **WHEN** the person opens a task's date sheet on a Sunday, with weeks starting on Monday
- **THEN** it offers Today and Tomorrow, and neither This weekend nor Next week

#### Scenario: Subtasks on a 390 px phone
- **WHEN** a task with three subtasks, one done, opens on a 390 px phone
- **THEN** the subtasks head reads "Subtasks 1 of 3" on one line, with the One at a time switch, and no bar or percentage

#### Scenario: A shared project
- **WHEN** the owner of a project with three members opens it on a phone
- **THEN** the line under its title reads "18% done · 3 members"

#### Scenario: Swipe to complete
- **WHEN** the person swipes a row to the right past the distance where letting go completes it
- **THEN** the device ticks once, and once more only if the finger goes back under that distance and past it again

### Requirement: What a task could have, in one Add row
On a phone the task page SHALL show as rows the facts the task has, and always Do, Reminder and Project while the person may change the task, each in a quiet tone with its action ("Set a date", "Add a reminder", "Choose a project") while unset, in the desktop column's order and words (see `web-app` "Task facts: what is set, and Add"); the parent task is its row, and the menu's Open parent task opens it, with no line under the title. While the person may change the task, the last card SHALL end with one Add details row, 48 px tall like the facts, that opens a sheet offering every other fact the task has no value for, grouped as on the desktop task page (see `web-app` "Task facts: what is set, and Add"), then the attach choices (files, a link); there SHALL be no chips and no paperclip under the note. Picking a fact SHALL show its row with its sheet open, and the row SHALL leave again when the sheet closes without a value. A fact that gets a value SHALL stay a row. Tapping a fact SHALL open its sheet, and a fact that can be unset, Priority included, SHALL have Clear there, which clears it through an op like any edit; the row then leaves and Add details offers it again. With a stored task fields layout (see `appearance-preferences` "Task fields preference"), its Always fields SHALL replace Do, Reminder and Project as the facts always shown, the rows SHALL be one card in the person's order, and a Hidden field SHALL NOT be offered in Add details while a value it has still shows. The sheet SHALL end with **Customise fields…**, which opens Settings → Appearance → Layout at Fields. A reader SHALL see no Add details row and only the facts the task has.

#### Scenario: A task with only a date
- **WHEN** the person opens a repeating task that has only a date and a project on a 390 px phone
- **THEN** the cards read Do, Reminder (Add a reminder), Repeat and Project, the last card ends with Add details, and nothing else stands between the cards and the subtasks

#### Scenario: Add a deadline
- **WHEN** the person taps Add details, picks Deadline and then Friday
- **THEN** Deadline shows as a row in the cards with Friday, and Add details no longer offers it

#### Scenario: A task without a date
- **WHEN** the person opens a task without a date and taps the Do row, which reads Set a date
- **THEN** the date sheet opens, and once a day is picked the Do row shows it

#### Scenario: Clear a priority
- **WHEN** the person taps Priority on a task, then Clear
- **THEN** the task has no priority, the Priority row leaves and Add details offers Priority again

#### Scenario: Attach
- **WHEN** the person taps Add details on a task they may change
- **THEN** the sheet ends with Choose files… and Add a link…

#### Scenario: Layout on a phone
- **WHEN** the person's layout has Start, Do, Deadline and Labels Always, in that order, every other field If set, and they open a task due today in Casa on a 390 px phone
- **THEN** one card reads Start (Set a start), Do (Today), Deadline (Set a deadline), Labels (Add labels), then Project (Casa), and ends with Add details

### Requirement: The task page's bar, Back and the menu
On a phone the task page's bar SHALL hold Back, named by the list the task was opened from, and the task's menu, and no other control unless the person keeps the arrows there. When the task was opened from a list, the menu SHALL start with Next task, carrying the task's place in the list ("4 of 10"), and Previous task, each disabled at the list's end, followed by **Arrows in the bar**, a check item that is off by default; `j` and `k` SHALL step as before. While Arrows in the bar is on, the bar SHALL hold Previous task and Next task between Back and the menu, each one tap and disabled at the list's end, and the menu SHALL leave out its Next task and Previous task and carry the place in the list on Arrows in the bar. The choice SHALL be stored on the device only, never synced, and SHALL work offline. The menu SHALL NOT offer Attach or Add a link, which the Add row holds.

#### Scenario: Step from the menu
- **WHEN** the person opens the fourth of ten tasks of Today on a phone, opens the menu and chooses Next task
- **THEN** the fifth task's page shows in place, and its menu says "5 of 10" once, under Next task

#### Scenario: Arrows kept in the bar
- **WHEN** the person turns on Arrows in the bar in the menu of the fourth of ten tasks of Today, then taps the bar's Next task
- **THEN** the fifth task's page shows with Previous task and Next task in its bar, its menu offers no Next task or Previous task and says "5 of 10" on Arrows in the bar, and another device of the person still shows Back and the menu alone

#### Scenario: Attach from the Add row only
- **WHEN** the person opens the menu of a task they may change on a phone
- **THEN** the menu offers neither Attach nor Add a link, and the Add row at the end of the cards offers both

### Requirement: Labels and Show on rows on phone rows
Below 768 px a task row of a list SHALL end its line of facts with the task's labels as one fact: their names in the task's order, separated by commas, after a tag icon, ending with an ellipsis when they do not fit, leaving out deleted labels and the label whose page is open. The row SHALL show the task's deadline as a fact right after the date, in the words of the desktop row: an hourglass and the countdown (`3d`, `Today`, `2d over`), or the date when the account shows deadlines as dates, in the danger colour once the deadline has come, has passed or falls before the task's date and muted otherwise, with the accessible name "Deadline <date>, <countdown>"; a completed task SHALL NOT show it. The row SHALL keep at most four facts, in this order: when, deadline, subtasks, repeat, project, labels. The row SHALL follow the list's Show on rows (OpenSpec `list-display-options` "Display options on project and label pages", `builtin-view-options` "Display options on Today, Upcoming and the Inbox"): with Labels off it SHALL show no labels, with Deadline off no deadline, with Date off no date, with Project off no project; every property is shown until the person turns it off. The task page SHALL still show every label. Presentation only: nothing is written, so it is the same offline and on every device that has synced the list's choice.

#### Scenario: Labels on a phone row
- **WHEN** the Inbox is open on a 390 px screen and a task in it has the labels "store" and "errand"
- **THEN** its row's facts end with "store, errand" after a tag icon

#### Scenario: Turn labels off on the phone
- **WHEN** the user turns off Labels under Show on rows in the Inbox's Display options on a phone
- **THEN** no Inbox row shows labels, the task page still does, and the user's other devices hide them in the Inbox too

#### Scenario: The label's own page
- **WHEN** the label "errand" is open on a phone and a task has the labels "errand" and "store"
- **THEN** its row shows "store" and not "errand"

#### Scenario: Four facts at most
- **WHEN** a repeating task with a date, subtasks, a project and a label is listed on a phone
- **THEN** its row shows the date, the subtasks, the repeat and the project, and the labels are on its task page

#### Scenario: A deadline on a phone row
- **WHEN** Today is open on a 390 px screen and a task planned for today has its deadline in three days
- **THEN** its row shows the date, then an hourglass and "3d", and a screen reader hears "Deadline" with the date and "3d"

#### Scenario: A passed deadline
- **WHEN** a task's deadline was two days ago and it is listed on a phone
- **THEN** its row shows "2d over" in the danger colour, and once it is completed the row shows no deadline

### Requirement: Four tabs in a floating pill
On a phone the app SHALL show Today, Upcoming, Inbox and Projects as four icon tabs, each with its accessible name, in one pill that floats over the bottom of the screen, with a round New task button beside it. Root screens SHALL show Search at the top-left and no notifications bell: the bell stays in the menu. The tabs SHALL work offline, as every screen they open does.

#### Scenario: Switch tabs
- **WHEN** the person taps the folder icon on a 390 px phone
- **THEN** the Projects tab opens and its icon carries the accent

#### Scenario: The bell in the menu
- **WHEN** the person opens Today on a phone
- **THEN** no bell shows in its bar, and the menu shows the bell

### Requirement: The Projects tab as cards
On a phone the Projects tab SHALL show each project as a card with its colour, its name, how many of its tasks are done out of all ("2 of 7"), a progress bar in segments and its next open task. The card of a project whose flow is Area (OpenSpec `project-flow` "Areas") or of a reusable list (OpenSpec `reusable-lists` "Reusable list mode"), which is restocked rather than finished, SHALL instead show how many of its tasks are open ("8 open tasks"), counted as the sidebar counts them with its sub-projects included, and no progress bar; with no open task it SHALL show no count. Notes, Habits and Calendar SHALL show as tiles before the projects, each only while its feature is on, so they keep the same place whatever the number of projects; New project SHALL follow the projects. The counts SHALL be the device's own, so they hold offline and converge as the tasks sync.

#### Scenario: A feature off
- **WHEN** the person turns Notes off in Settings → Features and opens Projects
- **THEN** no Notes tile shows

#### Scenario: An area
- **WHEN** "Home" is an area with 92 completed tasks and 8 open ones, two of them in its sub-project "Garden"
- **THEN** its card reads "8 open tasks" with no progress bar, and the sidebar counts 8 for "Home" folded

#### Scenario: A reusable list
- **WHEN** "Groceries" is a reusable list with 30 completed tasks and 1 open one
- **THEN** its card reads "1 open task" with no progress bar

#### Scenario: Tiles in one place
- **WHEN** the person has two projects on one account and twelve on another and opens Projects on a phone
- **THEN** the Notes, Habits and Calendar tiles are the first row on both, above the first project card

### Requirement: Habits as one row on Today
On a phone Today SHALL show the habits as one row, "Habits" with how many are done today ("0 of 3"), that opens the Habits page, where each habit shows its full name and its reminder.

#### Scenario: Open habits
- **WHEN** the person taps Habits on Today
- **THEN** the Habits page opens with every habit's name in full

### Requirement: Tablet bar and panel
On a touch screen from 768 px to below 1280 px wide and at least 640 px tall the app SHALL show, instead of the sidebar column, a rail that floats on the leading edge with the menu, Search, the four tabs of the phone's tab bar in the same order with the current one in the accent, and Add; the menu SHALL open the sidebar as a drawer over the page, closed by a tap outside it. Unless the person chose how tasks open in Settings, opening a task SHALL show it in a panel that floats over the trailing side with the list visible beside it, closed by its Close button, by a tap outside it or by Escape. With a mouse or a trackpad the sidebar column and the chosen way of opening tasks SHALL stay at every width, and so SHALL they on a phone held sideways, where the rail would not fit between the bars. Presentation only; it works offline.

#### Scenario: Open a task on a tablet
- **WHEN** the person taps a task on an 1180 px touch tablet
- **THEN** the task opens in the floating panel and the list stays visible beside it, and a tap on the list closes the panel

#### Scenario: Everything else from the menu
- **WHEN** the person taps the menu at the top of the rail
- **THEN** the sidebar opens as a drawer with the projects, labels and views

#### Scenario: A laptop keeps its sidebar
- **WHEN** the window is 1180 px wide with a mouse
- **THEN** the sidebar column shows and there is no rail

### Requirement: The add button on Habits
On a phone the Habits page SHALL keep the round add button beside the tab bar, and it SHALL open the New habit form, as the button starts a note on Notes; the page's header SHALL then have no add of its own. A habit's own page SHALL show no add button. Presentation only: the form writes the habit through the usual local operations, offline as well.

#### Scenario: Add from Habits
- **WHEN** the person opens Habits on a phone and taps the round add button
- **THEN** the New habit form opens, and the page header shows no **+**

### Requirement: The day closes
Below 768 px the Done today ring SHALL move to a new value rather than jump, except under reduced motion. When the last open task of Today is completed while Today is on screen, the phone SHALL play the success haptic once, as well as the completion's own feedback; the briefing already says the day is done.

#### Scenario: The last task of the day
- **WHEN** Today on a phone lists one open task, three were completed today, and the person completes the open one
- **THEN** the row leaves as every completed row does, the ring fills, and the success haptic plays once

#### Scenario: A day that never had tasks
- **WHEN** Today is opened on a phone with no task for today and none completed today
- **THEN** no haptic plays

### Requirement: The task grows into its page
When a task's page opens from a phone list with screen transitions on, the tapped row's title SHALL move into the page's title while the page slides in, and Back SHALL move the page's title back into the row. With reduced motion, Display mode or no view transitions, the screens SHALL change as they do without this.

#### Scenario: Open and back
- **WHEN** the person taps a task in Today on a phone with motion on, then taps Back
- **THEN** the title travels from the row to the page and back, and only one element is named for the shared title in each capture

### Requirement: A hold shows the task
On a phone the actions sheet for one task SHALL be headed by that task as its row shows it (the check's priority ring, the title and the facts), not by a count, and the sheet's accessible name SHALL be the task's title. Several tasks keep the count.

#### Scenario: Hold a row
- **WHEN** the person holds "Call the plumber" in Today on a phone and lets go
- **THEN** the actions sheet opens headed by "Call the plumber" with its date and project, and its actions are the ones the sheet offered before

### Requirement: Drop on a day
While a task is dragged in Upcoming on a phone, each day of the week strip SHALL take it as a drop, as that day's group in the list does: the task moves to that day with Undo, its time kept. A day without tasks SHALL take a drop although it cannot be tapped.

#### Scenario: Drag to Thursday
- **WHEN** the person drags a task due tomorrow onto Thursday in the week strip
- **THEN** the task is due on Thursday with its time unchanged and a toast offers Undo

### Requirement: Dates in one tap
Quick add's sheet on a phone SHALL show Today, Tomorrow and Next week, the quick dates of the date picker, as dashed chips while the line has no date; a tap SHALL set that date in the line as the date picker does, and the chips SHALL go once the line has a date.

#### Scenario: Tomorrow in one tap
- **WHEN** the person types "Call Anna" in quick add on a phone and taps Tomorrow
- **THEN** the line carries tomorrow's date as a chip and the date chips go

### Requirement: Empty lists on a phone
An empty list on a phone SHALL show its illustration, words and actions centred in the free height between the header and the tab bar, the illustration larger than on the desktop.

#### Scenario: Empty Inbox
- **WHEN** the Inbox is empty on a 390×844 phone
- **THEN** its illustration and words sit in the middle of the space under the header, above the tab bar

### Requirement: The header follows the screen
On a project's screen the light at the top SHALL take the project's colour. On Today, once its large title has scrolled away and the bar shows the title, the bar SHALL show the day's progress next to its title as a small ring and the count done of the day's tasks.

#### Scenario: A green project
- **WHEN** a project coloured green is opened on a phone
- **THEN** the light behind its title is green

#### Scenario: Progress stays in sight
- **WHEN** Today has 3 of 10 done and the person scrolls until the title moves into the bar
- **THEN** the bar shows "Today" with a ring and 3/10

### Requirement: Today's cards
Below 768 px Today at a glance SHALL lay its cards out in two columns rather than three equal tiles: Up next as a card across the full width with its time large, how long until it and its title on up to two lines; under it Done today and Late side by side, each named above its figure, and either across the full width when the other is not shown. A card's name SHALL wrap rather than be cut, and no figure SHALL be cut at 360 px.

#### Scenario: A day with everything
- **WHEN** Today has a next task at 11:00, 8 of 14 done and 3 late at 09:58 on a 390 px phone
- **THEN** the Up next card spans the width with 11:00, "in 1h 2m" and the title, and Done today (a ring and 8/14) and Late (3) share the row under it

#### Scenario: Nothing late
- **WHEN** no task is late
- **THEN** Done today spans the row and says how many are left

### Requirement: The phone screens are the default on a phone
Below 768 px the phone screens of this capability SHALL be shown on every device without anyone opening Settings: in the Android and iPhone apps, in a phone's browser and in the installed web app. A device that had turned the phone screens on while they were a trial SHALL keep them, and a device that had never chosen SHALL show them. From 768 px every screen is as it is without this capability.

What is shown changes what is drawn, not what is stored: no task, project or setting of the account is read or written differently, so nothing here depends on the network, and nothing is written as an operation.

#### Scenario: A phone that never chose
- **WHEN** a person opens the app on a 390 px phone after the update and had never turned the trial on
- **THEN** Today is the phone list

#### Scenario: A phone that had them on
- **WHEN** a person who had turned the phone screens on during the trial opens the app after the update
- **THEN** the phone screens are still shown

#### Scenario: A wide window
- **WHEN** the app is opened in a window 768 px wide or wider
- **THEN** every screen is the desktop screen

### Requirement: The phone screens have no switch
Settings SHALL NOT offer a switch for the phone screens, at any width, and the app SHALL NOT have a second layout for a window narrower than 768 px: such a window shows the phone screens of this capability, and nothing a person can set changes that.

A device on which an earlier version stored a choice for the switch "New phone screens" SHALL show the phone screens below 768 px whatever that choice was, and the app SHALL remove the stored choice from the device when it opens. The stored choice was never synced, sent to the server or written as an operation, so removing it writes no operation, needs no network, and leaves the person's other devices as they are.

From 768 px every screen SHALL be what it was before this requirement.

#### Scenario: A phone that had turned them off
- **WHEN** a person who had turned "New phone screens" off on a 390 px phone opens the app after the update
- **THEN** Today is the phone list, and the stored choice is gone from the device

#### Scenario: Settings
- **WHEN** a person opens Settings, then Appearance, at 390 px and at 1280 px
- **THEN** neither shows a switch for the phone screens

#### Scenario: Offline
- **WHEN** that phone opens the app after the update without a network
- **THEN** it shows the phone screens, and no operation is waiting to be sent because of it

#### Scenario: A wide window
- **WHEN** the app is opened in a window 1280 px wide before and after the update
- **THEN** Today, a project, the board, the calendar and Settings look the same

### Requirement: One date sheet for scheduling on a phone
Below 768 px, every way of scheduling one task SHALL open the phone date sheet: the task page's Do row, a swipe to the left on a row, and "Schedule…" in a row's menu, whether the menu was opened by a touch hold or by the row's More button. There SHALL be no list of choices with "Pick a day…" on a phone; every day of the month shown SHALL be one tap away in the sheet. Opened from a row (the swipe or the menu), the sheet SHALL also offer Someday and, under the month, the slots of today and of the task's day that do not hold the task yet, at most four; a picked day SHALL keep the task's time of day, take a parked task out of Someday, and be one step of undo history named "Rescheduled" with the Undo toast, as the earlier Schedule sheet's choices were. Choosing a slot SHALL add the task to it as before. Every choice is a local operation: it SHALL work offline and converge on every device like the same choice made anywhere else. From 768 px nothing changes.

#### Scenario: Schedule from a row's menu
- **WHEN** the person holds a row on a 390 px phone and chooses "Schedule…"
- **THEN** the date sheet opens with the quick choices, the month and Someday, and no "Pick a day…"

#### Scenario: A specific day in one tap
- **WHEN** the sheet is open from the menu and the person taps the 24th of the month shown
- **THEN** the sheet closes, the task is due on the 24th with its time kept, and the Undo toast reads "Rescheduled"

#### Scenario: A parked task
- **WHEN** the person schedules a task parked in Someday for tomorrow from a row
- **THEN** the task is due tomorrow and no longer in Someday, and one Undo parks it again without a date

#### Scenario: A slot today
- **WHEN** today has a slot "Admin" at 16:00 and the person opens the sheet from a row of another day's task
- **THEN** the sheet offers "Add to Admin 16:00" under the month, and choosing it adds the task to the slot

#### Scenario: A tablet
- **WHEN** the person chooses "Schedule…" in a row's menu at 1024 px with touch
- **THEN** the Schedule sheet with its list of choices opens, as before

### Requirement: Every screen has the phone header
Below 768 px, every screen inside the app's shell that has a page header SHALL show it as the phone header: a bar with the button that opens the drawer, or Back on a page that has a way back, then the page's own controls and its menu; under the bar the page's title large with its lead line; and the title in the bar once the large one has scrolled away. The shell's own phone bar SHALL NOT be shown on such a screen. Every action of the page's header and menu SHALL be offered, Help included. A header inside a page (a section's own) SHALL stay as it is.

This widens the first requirement of this capability: below 768 px a screen other than a task list or the task page is no longer unchanged. Its content, and everything it does, SHALL stay the page's own. Nothing here writes data.

#### Scenario: A screen that is not a list
- **WHEN** at 390 px a person opens Labels
- **THEN** the bar has the menu button and the page's controls, the title "Labels" is large under it, and the shell's own bar is not shown

#### Scenario: The same actions
- **WHEN** the person opens the menu of the calendar's week in the phone header
- **THEN** it offers every item of the week's menu, Help included

#### Scenario: A nested page
- **WHEN** the person opens Settings, then Appearance
- **THEN** the bar starts with Back, and Back returns to Settings

#### Scenario: The title follows the scroll
- **WHEN** the person scrolls Statistics until its large title is out of sight
- **THEN** the bar shows "Statistics"

#### Scenario: A wide window
- **WHEN** the window is 768 px or wider
- **THEN** every screen has the header it has without this capability

### Requirement: Every task row is the phone row
Below 768 px, every screen that lists tasks with the app's task row SHALL draw each as the phone task row of this capability: the check, the title on up to two lines, one line of facts. A tap SHALL open the task page; the check SHALL complete or reopen the task through the same write as the screen's row from 768 px; and where the screen's rows take a swipe, a hold menu or a tick, the phone row SHALL take the same. A task the person may not edit SHALL have its check off.

Every change made from such a row SHALL be written as the same operations as from 768 px, SHALL work offline, and SHALL converge with changes from other devices as that action does.

#### Scenario: A saved view
- **WHEN** at 390 px a person opens a saved view with three tasks
- **THEN** the three tasks are phone rows, in the view's order, and a tap on one opens its task page

#### Scenario: Completing in Next
- **WHEN** the person taps the check of a task in Next
- **THEN** the task is completed, Undo is offered, and another device shows it completed after sync

#### Scenario: Offline
- **WHEN** the phone is offline and the person completes a task in a filter's results
- **THEN** the row shows it completed at once, and the completion reaches the server when the phone is back online

### Requirement: One canvas for every screen
Below 768 px, every screen inside the shell SHALL sit on the phone UI's background with the same gutter at its sides as the task lists, and a list's group headings SHALL be drawn without their filled bar. No screen SHALL scroll sideways, and every control SHALL keep a target of at least 44 px.

#### Scenario: Moving between screens
- **WHEN** the person goes from Today to Labels to the calendar's week
- **THEN** the bar, the title's place and size, the background and the side gutter are the same on all three

#### Scenario: Nothing sideways
- **WHEN** each screen of the app is opened at 360 px
- **THEN** none scrolls sideways and none has a control smaller than 44 px

### Requirement: Empty days on the phone's Week
Below 640 px, in the Week drawn as a list of days, days in a row that have nothing to show (no task, projection, event or deadline under the Calendar's current choices) SHALL be one quiet line: the first and last day's short names and dates joined by a dash, or one day's full name and date when it stands alone, then "Nothing planned" in the faint tone. A day with something to show SHALL keep its heading and its rows in one card, today's heading in the accent with "Today" beside it. Activating an empty line SHALL open quick add with its first day as the date. The line SHALL be announced with every date it covers. It is drawn from local rows only and works offline; two devices holding the same rows draw the same lines.

#### Scenario: Two empty days
- **WHEN** a 390 px phone shows the week of 21 December, and the 21st and 22nd have nothing while the 23rd has a task
- **THEN** the list starts with one line "Mon 21 – Tue 22 · Nothing planned", then the heading "Wednesday 23" with its task

#### Scenario: Add on an empty day
- **WHEN** the user taps the line "Thursday 24 · Nothing planned"
- **THEN** quick add opens with the 24th as the date

#### Scenario: A day fills up
- **WHEN** a task is added to the 22nd on another device and the phone syncs
- **THEN** the line becomes "Monday 21 · Nothing planned" followed by the heading "Tuesday 22" and its task
