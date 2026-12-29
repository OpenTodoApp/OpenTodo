## MODIFIED Requirements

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
