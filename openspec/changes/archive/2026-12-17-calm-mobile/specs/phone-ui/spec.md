## ADDED Requirements

### Requirement: Four tabs in a floating pill
On a phone the app SHALL show Today, Upcoming, Inbox and Projects as four icon tabs, each with its accessible name, in one pill that floats over the bottom of the screen, with a round New task button beside it. Root screens SHALL show Search at the top-left and no notifications bell: the bell stays in the menu. The tabs SHALL work offline, as every screen they open does.

#### Scenario: Switch tabs
- **WHEN** the person taps the folder icon on a 390 px phone
- **THEN** the Projects tab opens and its icon carries the accent

#### Scenario: The bell in the menu
- **WHEN** the person opens Today on a phone
- **THEN** no bell shows in its bar, and the menu shows the bell

### Requirement: The Projects tab as cards
On a phone the Projects tab SHALL show each project as a card with its colour, its name, how many of its tasks are done out of all ("2 of 7"), a progress bar in segments and its next open task. Notes, Habits and Calendar SHALL show as tiles after the projects, each only while its feature is on, followed by New project. The counts SHALL be the device's own, so they hold offline and converge as the tasks sync.

#### Scenario: A feature off
- **WHEN** the person turns Notes off in Settings → Features and opens Projects
- **THEN** no Notes tile shows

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

## MODIFIED Requirements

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

### Requirement: What a task could have, in one Add row
On a phone the task page SHALL show as rows the facts the task has, and always Do, Reminder and Project while the person may change the task, each in a quiet tone with its action ("Set a date", "Add a reminder", "Choose a project") while unset, in the desktop column's order and words (see `web-app` "Task facts: what is set, and Add"); the parent task is its row, and the menu's Open parent task opens it, with no line under the title. While the person may change the task, the last card SHALL end with one Add details row, 48 px tall like the facts, that opens a sheet offering every other fact the task has no value for, grouped as on the desktop task page (see `web-app` "Task facts: what is set, and Add"), then the attach choices (files, a link); there SHALL be no chips and no paperclip under the note. Picking a fact SHALL show its row with its sheet open, and the row SHALL leave again when the sheet closes without a value. A fact that gets a value SHALL stay a row. Tapping a fact SHALL open its sheet, and a fact that can be unset, Priority included, SHALL have Clear there, which clears it through an op like any edit; the row then leaves and Add details offers it again. A reader SHALL see no Add details row and only the facts the task has.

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
