## ADDED Requirements

### Requirement: Time entries list
The Statistics screen SHALL list the period's time entries directly below the headline tiles, before the chart panels, in a flat panel headed "Time entries". It SHALL list exactly the entries the Tracked tile counts: the user's own live entries on live tasks (not in the Trash, not in a trashed project) whose `started_at` falls on a logical day of the period, each belonging to the logical day it started on. Other members' entries SHALL NOT be listed. Rows SHALL be ordered newest first by start, ties broken by id, so every device lists them in the same order.

Each row SHALL show the task's title, the entry's start and end times (`09:00–10:15`, in the user's clock format), its duration and its note when it has one. For every period but Today the row SHALL also show the entry's day, the first day of a longer period included. A running entry SHALL read as running in words ("now" in place of the end), and its duration SHALL count up to the current minute without a reload. Activating a row SHALL open its task on the Time tab, the way any task opens on that screen size; returning SHALL bring back Statistics on the same period. The list SHALL offer no editing of its own.

The list SHALL show the ten newest rows first and a "Show more" button that shows more rows each time it is activated, until all are shown; focus SHALL then move to the first row it added. When the period has no entries the panel SHALL be left out, since the Tracked tile already reads zero. The list SHALL be computed on the device from local rows like every statistic: it works offline, sends nothing, writes nothing, and updates live when an entry is added, edited, stopped or deleted on this device or arrives by sync. Synced devices SHALL list the same rows for the same period. There is nothing to converge, since the list writes nothing.

For an account with end-to-end encryption, task titles and notes SHALL be shown decrypted on the device, as the Time tab shows them, with the "cannot decrypt" placeholder for a value the device cannot decrypt. Nothing about the list SHALL leave the device.

The rows SHALL form a list with an accessible name, each row a single control whose accessible name reads the task, the times, the duration, the note, and "running" for a running entry. The ticking duration SHALL NOT be announced each minute. Each row SHALL be at least 44 px tall on a touch screen.

#### Scenario: Today's entries
- **WHEN** the user tracked "Write the report" from 09:00 to 10:15 with the note "first draft" and has "Call Mara" running since 14:05, and Statistics shows Today at 14:30
- **THEN** the list reads "Call Mara · 14:05–now · 25m" first and "Write the report · 09:00–10:15 · 1h 15m · first draft" second, without a day

#### Scenario: Open an entry to correct it
- **WHEN** the user activates the "Write the report" row
- **THEN** the task opens on its Time tab, where the entry's start, end and note can be edited, and going back shows Statistics on Today with the list updated

#### Scenario: A running entry counts up
- **WHEN** a running entry reads 25m and a minute passes
- **THEN** its row reads 26m, the Tracked tile grows by the same minute, and a screen reader does not announce the change

#### Scenario: Only the user's own entries
- **WHEN** another member tracked 30 minutes today on a task of a shared project the user also tracked
- **THEN** only the user's entry is listed, matching the Tracked tile

#### Scenario: Entry across midnight
- **WHEN** an entry started on Sunday at 23:30 and ended on Monday at 00:30, and the user chooses Today on Monday
- **THEN** the entry is not listed on Monday's Today; it is listed for Sunday under This week, if Sunday is in it, with its day shown

#### Scenario: A year of entries
- **WHEN** the user has 5,000 entries this year and chooses This year
- **THEN** the ten newest rows show at once with "Show more" after them, changing the period stays responsive, and the page keeps one vertical scroller

#### Scenario: Nothing tracked in the period
- **WHEN** the user tracked nothing today and chooses Today
- **THEN** the Tracked tile reads 0m and no Time entries panel is shown

#### Scenario: Offline edit
- **WHEN** the device is offline and the user changes an entry's end in the Time tab, then goes back to Statistics
- **THEN** the row shows the new end and duration at once, from local data, and no request is made for the list

#### Scenario: Entry edited on another device
- **WHEN** the user's laptop shows Statistics on Today and the user's phone changes an entry's note, then syncs
- **THEN** the laptop's row shows the new note without a reload

#### Scenario: Encrypted account
- **WHEN** an encrypted account lists today's entries
- **THEN** task titles and notes are the decrypted values, and the list makes no request

#### Scenario: Keyboard
- **WHEN** the user tabs from the period chooser past the menu and into the list and presses Enter on a row
- **THEN** the task opens on its Time tab, and going back returns to Statistics with focus on that row

### Requirement: Opening Statistics on a period
The address `/stats?period=<kind>`, where `<kind>` is one of the offered periods (`today`, `this-week`, `this-month`, `this-quarter`, `this-year`, `last-week`), SHALL open Statistics on that period. It SHALL NOT change the period this device remembers: `/stats` without a period still opens on the remembered one. An unknown or missing `period` SHALL open the remembered period and SHALL NOT be an error. Choosing a period on the screen SHALL remember it on the device as before and SHALL drop `period` from the address, so going back and forward shows what was on screen. The address is device navigation behind the app's sign-in: it reads and writes no task data, sends nothing, and works offline. There is nothing to converge.

#### Scenario: Opened from Today's header
- **WHEN** this device remembers This month and the user opens `/stats?period=today`
- **THEN** Statistics shows Today, and opening Statistics from the sidebar afterwards shows This month

#### Scenario: Unknown period
- **WHEN** the user opens `/stats?period=fortnight`
- **THEN** Statistics opens on the remembered period without an error

#### Scenario: Choosing after arriving by address
- **WHEN** the user arrived on `/stats?period=today` and chooses This week
- **THEN** the address reads `/stats`, This week is remembered on the device, and the dashboard shows the week

#### Scenario: Signed out
- **WHEN** a signed-out browser opens `/stats?period=today`
- **THEN** it shows the sign-in screen, like any other address of the app, and shows no statistics

## MODIFIED Requirements

### Requirement: Periods and comparison
Statistics SHALL be shown for one of, in this order: today, this week, this month, this quarter, this year and last week, default this week. Days SHALL be the user's logical days (OpenSpec `date-time-preferences`, "Logical today"). Today SHALL be the current logical day, from the day start up to now. A week SHALL start on the user's first day of the week preference, with the same boundaries as the filter periods `this week` and `last week`. Months, quarters and years SHALL be calendar units in logical days. A current period runs from its start up to now. Every figure SHALL be compared with the same number of days from the start of the previous unit (today with yesterday, last week with the week before, in full), and the comparison SHALL be shown in words and with an arrow, never by colour alone, in text colours that do not judge a rise or a fall as good or bad.

#### Scenario: Sunday start
- **WHEN** the first day of the week is Sunday and today is Wednesday 2026-10-14
- **THEN** "this week" covers 2026-10-11 up to now and "last week" covers 2026-10-04 to 2026-10-10

#### Scenario: Month to date
- **WHEN** today is 2026-10-10 and the user picks this month
- **THEN** the period covers 1–10 October and every tile compares with 1–10 September, for example "+12 % vs last month"

#### Scenario: Week end at the day start
- **WHEN** the first day of the week is Monday, the day start is `04:00` and it is 02:00 on Monday 2026-10-19
- **THEN** "this week" is still the week of 2026-10-12 and a task completed now counts in it, not in the next week

#### Scenario: Today at the day start
- **WHEN** the day start is `04:00`, it is 02:00 on Thursday 2026-10-15 and the user picks today
- **THEN** the period is Wednesday 2026-10-14, an entry started at 01:30 counts in it, and the tiles compare with Tuesday 2026-10-13, "vs yesterday"

#### Scenario: Today against yesterday
- **WHEN** the user completed 3 tasks yesterday and 2 so far today, and picks today
- **THEN** the Done tile reads 2 with "−33 % vs yesterday" and a downward arrow, in the muted tone

#### Scenario: Stored period no longer offered
- **WHEN** a device last showed "last 12 weeks" before this change
- **THEN** Statistics opens on this week and nothing is written to sync

### Requirement: Period choice on a phone
Below 768 px the Statistics screen SHALL have one row between the shell's bar and the tiles. The row SHALL start with one button that shows the chosen period's name and opens today, this week, this month, this quarter, this year and last week as a menu, the chosen one announced as checked, and SHALL end with the screen's menu. The period button's accessible name SHALL contain the period it shows, it SHALL be the first focusable control of the page, and its menu SHALL follow the menu keyboard model (arrow keys, Enter, Escape returning focus to the button). Choosing a period SHALL update the dashboard and be remembered on the device as before. Both controls SHALL be at least 44 × 44 px on a touch screen, and the row SHALL stay one row at 360 px in every interface language. From 768 px the period chooser SHALL be the radio group of six when the header has room for all six names in the interface language, and the same button otherwise. The row is device chrome: it reads and writes no task data, sends nothing, and works offline like the rest of the screen; there is nothing to converge.

#### Scenario: A small phone
- **WHEN** Statistics is opened on a 360 px touch screen with this week chosen
- **THEN** the row under the bar shows a button reading "This week" and the menu button at its end, and the tiles start directly under that row

#### Scenario: Choose a period by tap
- **WHEN** the user taps "This week" and chooses This quarter
- **THEN** the button reads "This quarter", the tiles and panels show the quarter, and opening the menu again shows This quarter checked

#### Scenario: Choose a period by keyboard
- **WHEN** the user focuses the period button with this week chosen and presses Enter, which opens the menu on its first item, Today, then ArrowDown twice and Enter
- **THEN** This month is chosen and focus is back on the period button

#### Scenario: Today first
- **WHEN** the user opens the period menu on a phone
- **THEN** Today is its first item, before This week

#### Scenario: Longer words
- **WHEN** Statistics is opened at 360 px in German or Italian
- **THEN** the period button and the menu button share one row and the page does not scroll sideways

#### Scenario: Wider screens
- **WHEN** Statistics is opened on a 1280 px screen in English
- **THEN** the header shows the six periods as a radio group, Today first, and the arrow keys change the period, as before

#### Scenario: A header without room for six
- **WHEN** Statistics is opened on a 768 px screen in French
- **THEN** the header shows the period button with the menu, on one row, and no period name is cut

### Requirement: Time entries export
The Statistics screen SHALL offer "Export time entries" in the menu beside the period chooser (after it, so the period chooser stays the first focusable control), producing the CSV defined by the time-tracking capability for the chosen period, Today included, from local data, so it works offline and matches the server's CSV for the same entries. Nothing SHALL be sent to produce it.

#### Scenario: Export the last 4 weeks
- **WHEN** the user chooses This month on 2026-10-28, four weeks into October, and Export time entries
- **THEN** a `time-entries-2026-10-01-2026-10-28.csv` download starts with one row per entry of the period, and no request leaves the device

#### Scenario: Export today
- **WHEN** the user chooses Today on 2026-12-01, with one running entry, and Export time entries
- **THEN** a `time-entries-2026-12-01-2026-12-01.csv` download starts with today's entries, the running one with an empty end and its minutes up to the export, while offline too

#### Scenario: Encrypted account
- **WHEN** an encrypted account exports its entries from Statistics
- **THEN** task titles, project names, labels and notes are the decrypted values, since the device holds the key

### Requirement: Dashboard panels
Below the tiles and the time entries list, the dashboard SHALL show these panels, each headed by the question it answers:
- **Keeping up:** completions and creations over the period as two lines, per day up to a month, per week for a quarter, per month for a year. The two lines are told apart by direct labels and line style as well as colour. For today, a single day, the panel SHALL state the day's completed and created counts in one sentence instead of a chart.
- **Where time goes:** the user's tracked time per project, the five projects with most time, then "other", tasks without a project as "Inbox". When the period holds no tracked time, completions per project with the same top-five rule.
- **A year of done tasks:** completions per logical day for the 53 weeks ending today, whatever the period, as a grid of weeks with five shades.
- **When you get things done:** completions in the period by logical weekday and local clock hour, with the hours laid out from the day start.
- **Estimates:** for tasks completed in the period that had an estimate and at least 5 minutes of the user's own tracked time, the median of tracked ÷ estimate in one sentence, and the up to three projects or labels with at least three such tasks whose median is furthest from 1.
- **Keeps slipping:** open live tasks whose due date this device's activity record shows was moved later or removed three or more times in the last 90 days, each linking to the task.

All panels SHALL count by the existing rules for what is counted, excluded rows and whose tasks count in shared projects. Only the user's own time entries count. Charts SHALL be drawn on the device without a chart image from a library, SHALL follow light and dark themes, and SHALL never convey a value by colour alone.

#### Scenario: Keeping up for a quarter
- **WHEN** the user picks this quarter in its fifth week
- **THEN** "Keeping up" shows five weekly points for completed and for created, labelled at the line ends, with the comparison to the first five weeks of the previous quarter in the tiles

#### Scenario: Keeping up today
- **WHEN** the user picks today after completing 4 tasks and creating 2
- **THEN** "Keeping up" reads one sentence saying 4 completed and 2 created today, with no chart and no Show as table

#### Scenario: Project breakdown
- **WHEN** the user completed tasks in seven projects this month and tracked no time
- **THEN** "Where time goes" names five projects with their completion counts and sums the rest as "other", in descending order

#### Scenario: Tracked per project
- **WHEN** this week holds entries on tasks of "Client A" (3 h) and the Inbox (40 m)
- **THEN** "Where time goes" lists "Client A 3h" and "Inbox 40m"

#### Scenario: Heatmap independent of the period
- **WHEN** the user switches from this week to this year
- **THEN** "A year of done tasks" keeps showing the same 53 weeks and only the other panels change

#### Scenario: Weekday and hour with a day start
- **WHEN** the day start is `04:00` and a task was completed on Thursday at 01:30
- **THEN** it counts on Wednesday's row in the 01:00 column, which is laid out after 23:00

#### Scenario: Estimates need enough tasks
- **WHEN** only two tasks completed this month had both an estimate and tracked time
- **THEN** the Estimates panel collapses to one line saying it needs at least three tracked tasks with estimates

#### Scenario: Keeps slipping
- **WHEN** a task's due date was moved later on 1, 8 and 15 October on this device and it is still open
- **THEN** it is listed under "Keeps slipping" with its project, and activating it opens the task

#### Scenario: Shared project
- **WHEN** another member completed a task assigned to the user in a shared project
- **THEN** it counts in no panel for the user, as in the headline counts
