# statistics Specification

## Purpose
What a user completed, created and let slip over a period, computed on the device from the data it already holds, shown as numbers and small charts, without sending anything to the server.

## Requirements

### Requirement: Statistics are computed on the device
Statistics SHALL be derived from the device's local task and project rows, time entries and local activity record at the time they are shown. The device SHALL send nothing to the server to compute them, SHALL write nothing (no op, no cache that syncs), and SHALL show them offline. Because every device holds the same rows after sync, every device SHALL show the same numbers for the same period, with one exception: the "keeps slipping" panel reads the device's own activity record, which is not synced, and SHALL say so. There is nothing to converge.

#### Scenario: Offline
- **WHEN** the user opens Statistics without a connection
- **THEN** the numbers and charts are shown from local data with no offline notice and no request is attempted

#### Scenario: Two devices agree
- **WHEN** two synced devices open Statistics for last week
- **THEN** they show identical counts, charts and project breakdowns

#### Scenario: No request
- **WHEN** Statistics is opened and used for a period
- **THEN** no request other than ordinary sync leaves the device and the server holds no statistics

#### Scenario: Slipping list is per device
- **WHEN** a laptop that has been in use for months and a phone set up yesterday open Statistics
- **THEN** every other panel shows identical values, and the "keeps slipping" panel on each says it is based on this device's history and may list different tasks

### Requirement: What is counted
For a period the device SHALL count: completed (live tasks, including recurring occurrence records and subtasks, with `completed_at` in the period), created (`created_at` in the period; occurrence records are not new tasks), completed late (completed on a local day after the task's due date), slipped (a due date in the period before today and not completed by the period's end), and time tracked (the minutes of the user's own live time entries whose `started_at` falls in the period, a running entry counted to now, an entry belonging to the local day it started on). Overdue now SHALL be open live tasks due before today. The day an instant falls on, and "today", SHALL be the user's logical day.

#### Scenario: Recurring occurrences count
- **WHEN** an `every day` task was completed on five days of the week
- **THEN** completed counts five for that week, one per occurrence record

#### Scenario: Slipped and late
- **WHEN** a task due Tuesday is still open on Friday, and another due Tuesday was completed on Thursday
- **THEN** slipped counts the first and completed late counts the second, and both are shown with their project

#### Scenario: Time tracked this week
- **WHEN** the user tracked 50 minutes on Monday, 70 minutes on Wednesday and another member tracked 30 minutes on a shared task this week
- **THEN** time tracked reads 2 h for this week, the other member's entry counts nothing, and both devices of the user show the same figure offline

#### Scenario: Entry across midnight
- **WHEN** an entry started on Sunday at 23:30 and ended on Monday at 00:30, and the week starts on Monday
- **THEN** its 60 minutes count for Sunday's week, not Monday's

#### Scenario: Completed after midnight is not late
- **WHEN** the day start is `04:00` and a task due Wednesday 14 October is completed at 01:30 on Thursday 15 October
- **THEN** it counts as completed on Wednesday, not late, and the per-day chart adds it to Wednesday's bar

#### Scenario: Same rows, same numbers
- **WHEN** two synced devices of the same user open Statistics for last week
- **THEN** they show identical numbers, because the day start is part of the synced row and the completions are the same instants

### Requirement: Excluded rows
Tasks in the Trash SHALL be excluded from every statistic, a habit's skipped occurrence SHALL NOT count anywhere, because it is not a completion, and tasks marked `sample` (the start guide's sample tasks), open or completed, SHALL be excluded from every statistic, so trying the app never changes a week's numbers. The same exclusions SHALL apply wherever the statistics' definitions are reused (the Loop pulse, the weekly digest), through one shared predicate pinned by the shared fixture, so every device and the server agree.

#### Scenario: Trashed task excluded
- **WHEN** a task completed on Monday is moved to the Trash on Tuesday
- **THEN** it no longer counts as completed for that week, and counts again if restored

#### Scenario: Skipped habit occurrence
- **WHEN** a habit was done on four days of the week and skipped on a fifth
- **THEN** completed counts four for that week and the skipped day is in no number

#### Scenario: Sample task excluded
- **WHEN** a new user completes two of the three sample tasks and one real task in their first week
- **THEN** Done reads 1 for that week, the created count does not include the samples, and the shared fixture holds this case

### Requirement: Whose tasks count in shared projects
In a shared project a completed task SHALL count for the account that completed it. When the task does not record who completed it (completed before that was recorded, or ticked on a public link), and for open tasks, it SHALL count for its assignee, or for the user when it is unassigned.

#### Scenario: Shared project tasks
- **WHEN** a shared project holds a task completed by the user but assigned to another member, a task completed by another member but assigned to the user, and older completed tasks that do not record who completed them
- **THEN** the first counts and the second does not, because who completed a task decides; of the older tasks, those assigned to the user or unassigned count and those assigned to another member do not

### Requirement: Encrypted accounts
For an account with end-to-end encryption the device SHALL compute statistics from the plaintext scheduling fields alone and SHALL show project names decrypted on the device, as every list does. Nothing about the statistics SHALL leave the device.

#### Scenario: Encrypted account
- **WHEN** an encrypted account opens Statistics
- **THEN** every number is present and the project breakdown shows decrypted names, or the "cannot decrypt" placeholder for a name the device cannot decrypt

### Requirement: Statistics screen
The web app SHALL show Statistics at `/stats`, reachable from the sidebar and by keyboard, with the period chooser as the first focusable control and the headline tiles before the charts. The page header SHALL hold the title, the period chooser and the menu; nothing SHALL stand between the header and the first panel. The panels SHALL flow by the width of the content, not of the window: one column below 40 rem, two from 40 rem and three from 80 rem, the page growing to at most 100 rem. In three columns "Am I keeping up?" and "When do I get things done?" SHALL each span two columns, and "How good are my estimates?" and "What keeps slipping?" SHALL share the third; in two columns "What keeps slipping?" SHALL span both, so no row has a hole. "A year of done tasks" SHALL come last and span every column. The tiles SHALL show four per row from 40 rem of content, two from 21.25 rem and one below. The page SHALL have one vertical scroller. The screen SHALL explain in one line that everything is computed on this device. A panel without data for the period SHALL collapse to one line saying what it needs, instead of an empty chart.

#### Scenario: Keyboard
- **WHEN** the user presses `g` then `Shift+S`, then Tab and the arrow keys
- **THEN** Statistics opens, the period chooser receives focus and the arrow keys change the period

#### Scenario: Empty history
- **WHEN** an account has completed nothing in the chosen period
- **THEN** the screen shows zeros and a short hint instead of empty charts

#### Scenario: Phone
- **WHEN** Statistics is opened at 390 px wide
- **THEN** the tiles show two per row, the panels stack in one column, the heatmap scrolls sideways inside its figure with the current week in view, and the page never scrolls sideways

#### Scenario: A large screen
- **WHEN** Statistics is opened at 1680 px wide with the sidebar shown
- **THEN** the dashboard uses the content's width up to 100 rem, the panels flow in three columns, and "A year of done tasks" spans the full width last

#### Scenario: A docked task beside it
- **WHEN** Statistics is opened at 1440 px and a task is docked beside it, leaving 38 rem of content
- **THEN** the panels flow in one column, as they would on a narrow window, and nothing scrolls sideways but the heatmap and the hour grid inside their cards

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

### Requirement: Headline tiles
The dashboard SHALL open with four tiles for the period:
- **Done:** completions, as counted today.
- **On time:** of the completions in the period whose task had a due date, the share completed on or before the logical day of that due date.
- **Streak:** the number of consecutive logical days ending today, or yesterday when nothing is completed yet today, with at least one counted completion. The tile also shows the best run within the last 53 weeks.
- **Tracked:** the user's tracked time in the period against the summed estimates of the tasks it was tracked on, each task counted once, with how many tracked tasks have no estimate.

Each tile SHALL show its change against the comparison period. A tile with nothing to measure SHALL show "–" with a reason.

Each tile SHALL also draw the shape of its value, as decoration beside the same facts in text: Done and Tracked a bar per day, week or month of the period (the buckets of "Am I keeping up?"), left out for Today; On time a meter of its share; Streak the last 14 logical days, a filled square for each day with a completion, today last. Activating the Done, On time or Tracked tile SHALL show the tasks behind it ("Looking behind a number").

#### Scenario: On time
- **WHEN** this week holds ten completions of tasks with a due date, eight on or before their due day, and four completions without a due date
- **THEN** On time reads 80 % and the four undated completions are not part of it

#### Scenario: Streak across the day start
- **WHEN** the day start is `04:00`, the user completed something on each of the last six logical days, and today's only completion was at 02:30 (counted for yesterday)
- **THEN** the streak reads 6 and is not broken until the end of today's logical day

#### Scenario: Tracked without estimates
- **WHEN** 5 h were tracked this week on three tasks, two with estimates of 2 h and 1 h and one without
- **THEN** the Tracked tile reads 5 h against 3 h estimated and says one tracked task has no estimate

#### Scenario: No due dates
- **WHEN** no task completed in the period had a due date
- **THEN** On time shows "–" and says there were no due dates in this period

#### Scenario: Shapes in the tiles
- **WHEN** this week holds completions on Monday (3), Tuesday (0) and Wednesday (5), and Wednesday is today
- **THEN** the Done tile draws three bars, the second empty and the third the tallest, and the Streak tile fills today's square and leaves Tuesday's empty

### Requirement: Dashboard panels
Below the tiles and the time entries list, the dashboard SHALL show these panels, each headed by the question it answers:
- **Keeping up:** completions and creations over the period as two lines, per day up to a month, per week for a quarter, per month for a year. The two lines are told apart by direct labels and line style as well as colour. For today, a single day, the panel SHALL state the day's completed and created counts in one sentence instead of a chart.
- **Where time goes:** the user's tracked time per project, the five projects with most time, then "other", tasks without a project as "Inbox". When the period holds no tracked time, completions per project with the same top-five rule. When a label was used in the period, the panel SHALL offer a choice between projects and labels: per label, a task counts once for each of its labels and a task without one counts as "No label". Each bar SHALL carry a mark at the previous period's value of the same project or label, on the same scale, named in the legend and in words in the tooltip and the table; a project or label without a previous value has no mark. The choice is remembered on the device.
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

#### Scenario: Time by label
- **WHEN** this week holds 2 h on a task labelled "deep" and "writing", 1 h on a task labelled "writing" and 30 m on a task without a label, and the user chooses Labels
- **THEN** the bars read "writing 3h", "deep 2h" and "No label 30m"

#### Scenario: The previous period beside a bar
- **WHEN** "Work" holds 3 h this week and held 2 h 10 m last week
- **THEN** its bar carries a mark at 2 h 10 m and its tooltip reads "Work: 3h · Last week: 2h 10m"

### Requirement: Accessible charts
Every chart SHALL be a figure with a heading, a one-sentence summary as its accessible name, and a "Show as table" control that shows the same values as a data table. Marks that carry a value (line points, heatmap days, dots, bars) SHALL be reachable by keyboard as one grid per chart, moved through with the arrow keys, and the focused mark SHALL show the same tooltip a pointer gets. Hit targets SHALL be at least 24 × 24 px. On touch a tap SHALL show the tooltip. A click, a tap, Enter or Space on a mark SHALL select it and show the tasks behind it ("Looking behind a number"); the selected mark SHALL say so to assistive technology (`aria-selected`) and show it by a ring, not by colour alone. With forced colours, the table SHALL be shown.

#### Scenario: Screen reader
- **WHEN** a screen reader user reaches "A year of done tasks"
- **THEN** it reads the panel's summary (total, busiest day, current streak), and "Show as table" exposes one row per month with the completions per day

#### Scenario: Keyboard through the heatmap
- **WHEN** the user focuses the heatmap and presses the left arrow twice
- **THEN** focus moves two days back and the tooltip reads, for example, "Tue 14 Oct: 5 completed"

#### Scenario: Colour not alone
- **WHEN** the dashboard is viewed in greyscale
- **THEN** completed and created stay distinguishable by line style and labels, and every heatmap value can be read from its tooltip or the table

### Requirement: Dashboard on large accounts
The dashboard SHALL compute every panel from one pass over the counted rows for the 53-week window. Changing the period SHALL not re-read the rows. It SHALL become usable without visible delay on an account with 20,000 tasks and 5,000 time entries, and SHALL show the tiles first if a panel is still being computed.

#### Scenario: Period change
- **WHEN** an account with 20,000 tasks switches from this week to this year
- **THEN** the panels update without reading the task table again and the period chooser stays responsive

### Requirement: Tile and panel presentation
Each headline tile SHALL show its value at the display step of the type scale with tabular figures, its name in the muted tone above the value, and its comparison or reason line in the muted tone below it, with the direction of a change carried by an arrow icon and its words, never by colour alone. The tiles, the time entries list and the panels SHALL sit in one well of the column surface (the sunken fill, the card radius, a border in dark), and each SHALL be a card on it (the card surface, the card radius, a border, no shadow): white on the well in light, the surface on the darker well in dark, so the cards stand out by lightness. A panel holds its heading, the chart or its one-line collapse, and the Show as table action. Cards in a row SHALL share the row's height.

#### Scenario: Tile at the display size
- **WHEN** this week's Done tile reads 12 with "+3 vs last week"
- **THEN** the 12 is set at the display step with tabular figures, "Done" sits above it in the muted tone, and the comparison line below it carries an upward arrow icon and the text "+3 vs last week" in the muted tone

#### Scenario: Flat panels
- **WHEN** the dashboard shows "Am I keeping up?" beside "Where does my time go?" at 1280 px in light and in dark
- **THEN** neither is a flat section any more: both are cards of the same height with a border and no shadow, on the sunken well, as the tiles are

#### Scenario: Phone
- **WHEN** Statistics is opened at 390 px wide
- **THEN** the tiles show two per row with their values at the display step without clipping, and the cards stack in one column inside the well, which keeps its own padding narrow so the cards keep their width

### Requirement: Project health
The device SHALL work out one health word per live, unarchived project from the project's counted tasks (live, not a skipped habit occurrence, not a start guide sample, as in "Excluded rows"; in a shared project every member's tasks, since health describes the project, not the user), taking the first rule that holds: **Late** when an open task's deadline is before today, with the task's title when only one is, else how many; **Overdue** when an open task is due before today, with how many; **Quiet** when neither the project nor any of its tasks changed for 7 days, with the number of days; **On track** otherwise; and no word ("Nothing open") when no task is open. Open tasks SHALL include deferred and someday tasks. "Today" SHALL be the user's logical day, and a change SHALL be the newest timestamp in the synced row clocks, so every synced device shows the same words. Progress SHALL be completed tasks over completed and open tasks, counting a recurring series once through its open task. Like every statistic, health SHALL be computed on the device from local rows at the time it is shown, offline too, with no request, no write and nothing stored on the server.

#### Scenario: The first rule that holds
- **WHEN** a project has an open task whose deadline was last Friday and another open task due yesterday, and nothing in it changed for ten days
- **THEN** its health is Late, naming the task past its deadline

#### Scenario: A deadline today is not late
- **WHEN** a project's only open task has its deadline today and the project changed this morning
- **THEN** its health is On track

#### Scenario: Ticking a task wakes a quiet project
- **WHEN** a project reads "Quiet · 12 days" and the user completes one of its tasks
- **THEN** it reads On track at once, offline too

#### Scenario: Shared project
- **WHEN** a shared project's only late task is assigned to another member
- **THEN** the project reads Overdue for every member, while the user's own Statistics do not count that task

#### Scenario: Recurring series and samples
- **WHEN** a project holds a daily series completed on five days and the start guide's sample tasks
- **THEN** its progress counts the series once as open and the samples not at all

#### Scenario: Two devices agree
- **WHEN** two synced devices open All projects
- **THEN** they show the same health word and detail for every project, and only the "Updated" phrase may differ by the minute

### Requirement: Areas in project health
For a project whose flow is Area (project-flow "Areas"), project health SHALL skip the Quiet rule: an area with open tasks and no Late or Overdue task SHALL read On track however long it has not changed. Its progress SHALL not be computed or shown; the All projects page SHALL show "Area" in its progress cell and SHALL sort areas after projects with a progress when sorting by progress. Late and Overdue SHALL apply as for any project. A reusable list (reusable-lists "Reusable list mode") is restocked rather than finished, so its progress SHALL not be shown either: its progress cell SHALL stay empty, it SHALL sort with the projects that have no progress, and its health SHALL follow the rules of any project; its tasks still count in a folded parent's progress. Like all health, this SHALL be computed on the device, offline, with no write, and SHALL follow a flow change synced from another device without a reload.

#### Scenario: A quiet area is fine
- **WHEN** the area "Home" has open tasks, none overdue or late, and no change for 30 days
- **THEN** its health is On track and its progress cell reads "Area"

#### Scenario: Overdue in an area
- **WHEN** an open task of the area "Home" was due yesterday
- **THEN** its health is Overdue with the count, as for any project

#### Scenario: A reusable list has no progress
- **WHEN** the reusable list "Groceries" holds two open items and fifteen ticked off on earlier trips
- **THEN** its progress cell on the All projects page is empty and its project page shows no progress, while its health is worked out as for any project

### Requirement: Maintenance in project health
For a project in maintenance (project-organization "Maintenance status"), project health SHALL keep the Late rule. When Late does not hold and the project has an open task, its health word SHALL be "Maintenance" in place of Overdue, Quiet and On track, with no detail. Its progress SHALL be computed and shown as for any project. When sorting the All projects page by health, Maintenance SHALL rank after On track and before projects with nothing open. Like all health, this SHALL be computed on the device from local rows, offline, with no write, the same on every synced device, and SHALL follow a status change synced from another member without a reload.

#### Scenario: Overdue tasks during a busy season
- **WHEN** "Garden" is in maintenance, has two tasks due last week and no change for 20 days
- **THEN** its health reads "Maintenance", not Overdue or Quiet

#### Scenario: A passed deadline still shows
- **WHEN** "Garden" is in maintenance and an open task's deadline was yesterday
- **THEN** its health reads Late with the task's title

#### Scenario: End maintenance
- **WHEN** another member ends maintenance on "Garden" and this device syncs
- **THEN** its health reads Overdue again without a reload

### Requirement: Period choice on a phone
At every width the Statistics screen SHALL keep its period choice in the header's one row: one button that shows the chosen period's name and opens today, this week, this month, this quarter, this year and last week as a menu, the chosen one announced as checked, then the screen's menu and Help. Below 768 px the button and the menu SHALL be the shell's bar's actions. There SHALL be no second header row and no grey well around the figures: the tiles and panels sit on the page. The period button's accessible name SHALL contain the period it shows, it SHALL be the first focusable control of the page after the heading, and its menu SHALL follow the menu keyboard model (arrow keys, Enter, Escape returning focus to the button). Choosing a period SHALL update the dashboard and be remembered on the device as before. Both controls SHALL be at least 44 × 44 px on a touch screen, and the header SHALL stay one row at 360 px in every interface language. The row is device chrome: it reads and writes no task data, sends nothing, and works offline like the rest of the screen; there is nothing to converge.

#### Scenario: A small phone
- **WHEN** Statistics is opened on a 360 px touch screen with this week chosen
- **THEN** the bar shows a button reading "This week" and the menu button, and the tiles start directly under the title

#### Scenario: Choose a period by tap
- **WHEN** the user taps "This week" and chooses This quarter
- **THEN** the button reads "This quarter", the tiles and panels show the quarter, and opening the menu again shows This quarter checked

#### Scenario: Choose a period by keyboard
- **WHEN** the user focuses the period button with this week chosen and presses Enter, which opens the menu on its first item, Today, then ArrowDown twice and Enter
- **THEN** This month is chosen and focus is back on the period button

#### Scenario: Today first
- **WHEN** the user opens the period menu
- **THEN** Today is its first item, before This week

#### Scenario: Longer words
- **WHEN** Statistics is opened at 360 px in German or Italian
- **THEN** the period button and the menu button share one row and the page does not scroll sideways

#### Scenario: Wider screens
- **WHEN** Statistics is opened on a 1280 px screen in English
- **THEN** the header is one row: the title, the period button, the menu and Help, and the tiles sit on the page without a well

#### Scenario: A header without room for six
- **WHEN** Statistics is opened on a 768 px screen in French
- **THEN** the header shows the period button with the menu, on one row, and no period name is cut

### Requirement: Sideways regions show that they continue
A region of the Statistics page that scrolls sideways inside itself (the heatmap, the weekday and hour grid, and a chart's table) SHALL fade out at an edge while content is hidden past that edge, and SHALL show no fade at an edge with nothing past it, so a region that fits shows none. The heatmap SHALL still open on the current week, with its fade on the side of the earlier weeks. Each region SHALL scroll with a finger, and the page itself SHALL never scroll sideways. "Show as table" SHALL open and close a chart's table on a phone as elsewhere. The fade is drawn on the device from the region's own size: it reads no data, needs no connection and writes nothing.

#### Scenario: The heatmap on a phone
- **WHEN** Statistics is open at 360 px
- **THEN** the heatmap shows the current week at its right edge and fades out at its left edge, where the earlier weeks are

#### Scenario: Scrolled part way
- **WHEN** the user drags the weekday and hour grid sideways by half its width
- **THEN** both of its edges fade, and the page has not moved sideways

#### Scenario: At the end
- **WHEN** the user scrolls the weekday and hour grid to its last hour
- **THEN** only its left edge fades

#### Scenario: A wide table
- **WHEN** the user taps "Show as table" on the heatmap at 390 px
- **THEN** the table opens under the chart, scrolls sideways inside itself, fades at its right edge, and the control reads "Hide table"

#### Scenario: A region that fits
- **WHEN** Statistics is open at 1280 px and every chart fits its panel
- **THEN** no region shows a fade

### Requirement: Time entries list
The Statistics screen SHALL list the period's time entries directly below the headline tiles, before the chart panels, in a card headed "Time entries", across the full width. From 64 rem of content its rows SHALL flow in two columns, row by row, newest first. It SHALL list exactly the entries the Tracked tile counts: the user's own live entries on live tasks (not in the Trash, not in a trashed project) whose `started_at` falls on a logical day of the period, each belonging to the logical day it started on. Other members' entries SHALL NOT be listed. Rows SHALL be ordered newest first by start, ties broken by id, so every device lists them in the same order.

Each row SHALL show the task's title, the entry's start and end times (`09:00–10:15`, in the user's clock format), its duration and its note when it has one. For every period but Today the row SHALL also show the entry's day, the first day of a longer period included. A running entry SHALL read as running in words ("now" in place of the end), and its duration SHALL count up to the current minute without a reload. Activating a row SHALL open its task with its Time entries open, the way any task opens on that screen size; returning SHALL bring back Statistics on the same period. The list SHALL offer no editing of its own.

The list SHALL show the ten newest rows first and a "Show more" button that shows more rows each time it is activated, until all are shown; focus SHALL then move to the first row it added. When the period has no entries the panel SHALL be left out, since the Tracked tile already reads zero. The list SHALL be computed on the device from local rows like every statistic: it works offline, sends nothing, writes nothing, and updates live when an entry is added, edited, stopped or deleted on this device or arrives by sync. Synced devices SHALL list the same rows for the same period. There is nothing to converge, since the list writes nothing.

For an account with end-to-end encryption, task titles and notes SHALL be shown decrypted on the device, as the task's Time entries show them, with the "cannot decrypt" placeholder for a value the device cannot decrypt. Nothing about the list SHALL leave the device.

The rows SHALL form a list with an accessible name, each row a single control whose accessible name reads the task, the times, the duration, the note, and "running" for a running entry. The ticking duration SHALL NOT be announced each minute. Each row SHALL be at least 44 px tall on a touch screen.

#### Scenario: Today's entries
- **WHEN** the user tracked "Write the report" from 09:00 to 10:15 with the note "first draft" and has "Call Mara" running since 14:05, and Statistics shows Today at 14:30
- **THEN** the list reads "Call Mara · 14:05–now · 25m" first and "Write the report · 09:00–10:15 · 1h 15m · first draft" second, without a day

#### Scenario: Open an entry to correct it
- **WHEN** the user activates the "Write the report" row
- **THEN** the task opens with its Time entries open, where the entry's start, end and note can be edited, and going back shows Statistics on Today with the list updated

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
- **WHEN** the device is offline and the user changes an entry's end in Time entries, then goes back to Statistics
- **THEN** the row shows the new end and duration at once, from local data, and no request is made for the list

#### Scenario: Entry edited on another device
- **WHEN** the user's laptop shows Statistics on Today and the user's phone changes an entry's note, then syncs
- **THEN** the laptop's row shows the new note without a reload

#### Scenario: Encrypted account
- **WHEN** an encrypted account lists today's entries
- **THEN** task titles and notes are the decrypted values, and the list makes no request

#### Scenario: Keyboard
- **WHEN** the user tabs from the period chooser past the menu and into the list and presses Enter on a row
- **THEN** the task opens with its Time entries open, and going back returns to Statistics with focus on that row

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

### Requirement: Looking behind a number
Activating a mark of a chart or the Done, On time or Tracked tile SHALL show, in place, the tasks behind it: under that chart and above its table, or below the tiles for a tile. The details SHALL be headed by the mark's name and value and SHALL list:
- for a day, week or month of "Am I keeping up?": the tasks completed in it, then the tasks created in it;
- for a bar of "Where does my time go?": with tracked time, the tasks of that project or label with the time tracked on each, most first; with completions, the completed tasks of it; for "Other", the same over the projects or labels folded into it;
- for a day of "A year of done tasks": the tasks completed that day;
- for a weekday and hour of "When do I get things done?": the tasks completed in the period on that logical weekday in that clock hour;
- for Done: the period's completions, newest first; for On time: the completions with a due date that came after it, each with how many days late; for Tracked: the tasks the period's own time went on, most time first, with their time.

Each listed task SHALL show its title and its project, with the time of completion or the tracked time, and activating it SHALL open the task the way any task opens on that screen size. The details SHALL list ten tasks first and a "Show more" button for the rest. They SHALL follow the counting rules of every statistic, so their count equals the mark's or tile's value (for a label, the tasks carrying it). Activating the same mark or tile again, Escape on the mark, the tile or in the details, or the details' close button SHALL hide them, and Escape in the details or the close button SHALL return focus to the mark or tile. A mark or tile with nothing behind it (a day without completions, On time with no late completion) SHALL not be selectable. One selection SHALL be shown per panel and one for the tiles; a period change SHALL hide every selection. A selection SHALL be kept by what it names (a day, a project or label, a weekday and hour), so it stays on the same item when a sync or a new day moves the marks, and SHALL end when that item is gone. A selection SHALL not be kept when the user leaves Statistics.

Like every statistic the details SHALL be computed on the device from the rows the dashboard already holds, offline too, with no request and no write, and synced devices SHALL list the same tasks for the same selection. There is nothing to converge, since nothing is written. For an encrypted account titles SHALL be the decrypted values the device holds.

The details SHALL be a region labelled by their own heading, announced politely when the user selects, never when a sync changes a count, with focus left on the mark so the arrow keys keep exploring. A tile SHALL be a button whose name is its visible label and value and which says whether its details are shown. Each listed task SHALL be at least 44 px tall on a touch screen.

#### Scenario: The tasks of a day
- **WHEN** the user activates Tuesday in "Am I keeping up?" for this week, which reads 5 completed and 2 created
- **THEN** the details below the chart read "Tuesday 13 Oct · 5 completed, 2 created" and list the five completed tasks and then the two created ones

#### Scenario: Keyboard through the marks
- **WHEN** the user focuses "When do I get things done?", moves with the arrow keys to Thursday 14:00 and presses Enter
- **THEN** the cell is selected and the details list the tasks completed on Thursdays at 14:00 in the period; pressing Escape hides them and focus stays on the cell

#### Scenario: Late completions
- **WHEN** this week's On time reads 80 % of 10 tasks with a due date and the user activates the tile
- **THEN** the details below the tiles list the two tasks completed after their due date, each with how many days late

#### Scenario: Open a task from the details
- **WHEN** the user activates a task in the details
- **THEN** the task opens as it would from any list on that screen size, and going back shows Statistics on the same period without the details

#### Scenario: Offline
- **WHEN** the device is offline and the user activates a heatmap day
- **THEN** the details list that day's completions from local data and no request is made

#### Scenario: A selection follows its item
- **WHEN** the details of "Home" are shown and a sync adds time that moves "Home" to the first bar
- **THEN** "Home" stays selected with its new total, and the polite region does not announce the new count

#### Scenario: Period change
- **WHEN** details are shown and the user chooses another period
- **THEN** every details region is hidden and the charts show the new period

### Requirement: A year of notes
Where Notes is on, the dashboard SHALL show "A year of notes" under "A year of done tasks": notes written per logical day for the 53 weeks ending today, whatever the period, in the same grid and shades. A note SHALL count on the logical day it was created when it has a title or text, is not a template, is not in the Trash, and is personal or in a project that is not shared and not in the Trash; a shelved note counts. The panel SHALL show no streak and no score; its summary SHALL give the total and the busiest day. It SHALL be absent when no note was written in those weeks.

#### Scenario: Writing shows up
- **WHEN** the user wrote two personal notes yesterday and one today in a project of their own
- **THEN** "A year of notes" shades yesterday and today, and its summary says 3 notes written, busiest day yesterday with 2

#### Scenario: Not counted
- **WHEN** the only notes in the last 53 weeks are a template, a note in the Trash, an empty daily note and a note in a shared project
- **THEN** "A year of notes" is not shown

#### Scenario: Notes off
- **WHEN** the workspace has Notes turned off
- **THEN** "A year of notes" is not shown, whatever notes exist

### Requirement: The weekday and hour grid fits a half-width card
With a fine pointer the weekday and hour grid's columns SHALL be 16 px, its largest dot no larger, so the 24 hours fit a half-width card at 1280 px without scrolling and no dot is cut or faded at the card's edge; on touch the columns stay 24 px and the grid scrolls sideways inside its card as before.

#### Scenario: Late completions on a Thursday
- **WHEN** Statistics shows this week at 1280 px and a task was completed on Thursday at 22:00
- **THEN** Thursday's 22:00 dot is whole inside the card, in the light and the dark theme

### Requirement: Time entries grouped by task
The time entries of Statistics SHALL be shown by entry, by task or by top-level task, chosen beside the list and remembered on the device. A group SHALL show the task, the total duration and the number of entries, say when it includes subtasks, and open the task with its time.

#### Scenario: Grouped by top-level task
- **WHEN** the person groups by top-level task and a task and its subtask have three entries in the period
- **THEN** one group shows the task, their total and "3 entries, with subtasks"
