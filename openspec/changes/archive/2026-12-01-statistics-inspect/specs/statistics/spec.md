## MODIFIED Requirements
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

### Requirement: Time entries list
The Statistics screen SHALL list the period's time entries directly below the headline tiles, before the chart panels, in a card headed "Time entries", across the full width. From 64 rem of content its rows SHALL flow in two columns, row by row, newest first. It SHALL list exactly the entries the Tracked tile counts: the user's own live entries on live tasks (not in the Trash, not in a trashed project) whose `started_at` falls on a logical day of the period, each belonging to the logical day it started on. Other members' entries SHALL NOT be listed. Rows SHALL be ordered newest first by start, ties broken by id, so every device lists them in the same order.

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

## ADDED Requirements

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
