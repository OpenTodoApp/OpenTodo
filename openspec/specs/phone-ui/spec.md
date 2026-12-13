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
Below 768 px, Upcoming in the phone UI SHALL show the next seven days, from tomorrow, as a row of day pills under its title, each with its short weekday, its date and one dot per task up to three. A day with tasks SHALL scroll the list to that day's group when tapped; a day without SHALL be shown without a card and SHALL NOT be offered. Each day's name for assistive technology SHALL start with its visible weekday and date and end with its number of tasks. The counts SHALL be the day groups Upcoming lists.

#### Scenario: A busy tomorrow
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day
- **THEN** tomorrow's pill shows three dots, the third day's one, the other five days none and they cannot be chosen, and tapping tomorrow scrolls to Tomorrow

### Requirement: The look of the phone lists
Below 768 px every phone list SHALL draw a soft light of the accent behind its title that fades before the first rows, and its bar at the top SHALL be clear until the title has scrolled away and then frosted with its hairline. A card of phone rows, a tile and the task page's cards and the date sheet's groups SHALL have the phone card radius (16 px). The light SHALL NOT print. Presentation only.

#### Scenario: The title in the light
- **WHEN** Today is open at the top on a phone, in the light or the dark theme
- **THEN** a wash of the accent shows behind the title and is gone before the first group, and the bar at the top has no hairline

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
On a phone Today SHALL show the Up next card only while it lists two open tasks or more. When Today's briefing says the day is done or clear, Today SHALL NOT also show its empty state. Upcoming's briefing SHALL show its lead and what stands out. It SHALL NOT add that every day still has room, nor what tomorrow starts with, which the week strip and the first day's group show.

#### Scenario: One task left today
- **WHEN** Today lists one open task and Today opens on a phone
- **THEN** no Up next card shows, and the Done today card and the task's row do

#### Scenario: The day is done
- **WHEN** the last task of today is completed on a phone
- **THEN** the briefing says the day is done and what tomorrow starts with, and no "Nothing due today" shows under it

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
On a phone the task page SHALL show as rows only the facts the task has, the date included only when it has one, in the desktop column's order and words (see `web-app` "Task facts: what is set, and Add"); the parent task is its row, and the menu's Open parent task opens it, with no line under the title. While the person may change the task, the last card SHALL end with one Add row, 48 px tall like the facts, that opens a sheet offering every fact the task has no value for, grouped as on the desktop task page (see `web-app` "Task facts: what is set, and Add"), then the attach choices (files, a link); there SHALL be no chips and no paperclip under the note. Picking Do SHALL open the date sheet; picking another fact SHALL show its row with its sheet open, and the row SHALL leave again when the sheet closes without a value. A fact that gets a value SHALL stay a row. A reader SHALL see no Add row.

#### Scenario: A task with only a date
- **WHEN** the person opens a repeating task that has only a date and a project on a 390 px phone
- **THEN** the cards read Do, Repeat and Project, the last card ends with Add, and nothing else stands between the cards and the subtasks

#### Scenario: Add a deadline
- **WHEN** the person taps Add, picks Deadline and then Friday
- **THEN** Deadline shows as a row in the cards with Friday, and Add no longer offers it

#### Scenario: A task without a date
- **WHEN** the person opens a task without a date, taps Add and picks Do
- **THEN** the date sheet opens, and once a day is picked the Do row shows it

#### Scenario: Attach
- **WHEN** the person taps Add on a task they may change
- **THEN** the sheet ends with Choose files… and Add a link…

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
