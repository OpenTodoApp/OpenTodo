# habits Specification

## Purpose
Lets a recurring task be tracked as a habit: its streak and month history are derived on the device from the occurrence records the series already writes, and a skip keeps the chain without counting as done.

## Requirements

### Requirement: Habit flag
A task SHALL have an additive boolean `habit`, default false. The detail panel SHALL offer it for an open task with a recurrence rule, a calendar rule or one counted from completion ("A habit counted from its last check-in"). The flag SHALL be settable offline, synced as an ordinary field operation and SHALL converge by last-writer-wins. A task whose rule is removed SHALL keep the flag but show no habit statistics until it has a rule again.

#### Scenario: Turn a recurring task into a habit offline
- **WHEN** the device is offline and the user turns on "Track as a habit" on a task with `every day`
- **THEN** the streak and month history appear at once on that device, and the flag reaches the user's other devices on the next sync

#### Scenario: Not offered without a schedule
- **WHEN** the user opens a task without a rule
- **THEN** the habit switch is not offered, and a flag the task already carries changes nothing on screen

#### Scenario: Offered for a rule counted from completion
- **WHEN** the user opens a task with `every 3 days after completion`
- **THEN** the habit switch is offered

#### Scenario: Concurrent toggles
- **WHEN** device A turns the flag on and device B turns it off, both offline, and both sync
- **THEN** every device ends with the value written with the greater timestamp

### Requirement: Skipping a habit records a skipped occurrence
Skipping the current occurrence of a habit SHALL write that date's occurrence record (the same derived id a completion writes, `completed_at` set, `series_id` pointing at the series) with the additive boolean `skipped` true, and move the series on, in one batch. Completing a habit SHALL write the record with `skipped` false. Both SHALL work offline; because the record id is derived, devices acting on the same occurrence converge to one record.

#### Scenario: Skip today
- **WHEN** the user skips a habit with `every day` due 2026-10-14
- **THEN** the series is due 2026-10-15, the 14th shows as skipped in the habit's history, and nothing is added to Completed

#### Scenario: Skip on two devices
- **WHEN** two devices skip the same occurrence of a habit offline and sync
- **THEN** every device holds one skipped record for that date and the series is one step ahead, not two

#### Scenario: Completed on one device, skipped on another
- **WHEN** device A completes the 14th and device B skips the 14th, both offline, and both sync
- **THEN** every device holds one record for the 14th whose state (done or skipped) is the one written with the greater timestamp, and the streak is unbroken either way

#### Scenario: Non-habit skip is unchanged
- **WHEN** the user skips a recurring task that is not a habit
- **THEN** only its due date changes and no record is written

### Requirement: Skipped records are not completions
A skipped occurrence record SHALL NOT appear in Completed, SHALL NOT match `completed` filter queries and SHALL NOT count towards a rule's `for N times`. It SHALL be included in the JSON export and in the habit's history. It SHALL be excluded on every device and by the server's occurrence count, so the end of a series converges.

#### Scenario: Completed view
- **WHEN** a habit was skipped on the 13th and completed on the 14th
- **THEN** Completed lists the 14th only

#### Scenario: Count towards the end condition
- **WHEN** a habit with `every day for 3 times` is skipped once and completed twice
- **THEN** it is still open with a third completion to come, on every device and through the API

#### Scenario: Export
- **WHEN** the user downloads the JSON export
- **THEN** the skipped record is present as a task with `series_id`, `completed_at` and `skipped: true`

### Requirement: Streak derived from the schedule and the records
A habit's scheduled dates SHALL be the dates its calendar rule matches plus any date with an occurrence record. The current streak SHALL count consecutive scheduled dates with a record (done or skipped), walking back from the date before the current occurrence. The current occurrence SHALL be pending, never missed; an earlier scheduled date without a record ends the streak. The best streak is the longest such run. Both SHALL be computed on the device only. Where the computation compares with "today" (the occurrence is at risk once its date is before today; the month grid marks today), today SHALL be the user's logical today (OpenSpec `date-time-preferences`, "Logical today"). A record's date stays the occurrence's due date, whatever the clock said when it was written; for a record that carries `occurrence_date` (OpenSpec `recurring-tasks`, "Occurrence records") its date SHALL be that occurrence date, even when the record was moved to another day. An open record SHALL read as pending on its date until it is done or skipped, and as missed once its date is before the current occurrence and it is still open. A record done or skipped ahead of time SHALL count on its date once that date is before the current occurrence.

#### Scenario: Three days in a row
- **WHEN** a habit with `every day` has records for the 11th, 12th and 13th and is due on the 14th, not yet done
- **THEN** the streak is 3, shown without an "at risk" mark until the day is over

#### Scenario: Missed day breaks the chain
- **WHEN** the same habit has records for the 11th and 13th but none for the 12th
- **THEN** the streak is 1

#### Scenario: Skipped day keeps the chain
- **WHEN** the same habit has done records for the 11th and 13th and a skipped record for the 12th
- **THEN** the streak is 2, because the skipped day neither breaks nor extends it

#### Scenario: Weekly habit
- **WHEN** a habit with `every mon, wed, fri` has records for Monday and Wednesday and is due on Friday
- **THEN** the streak is 2 and Tuesday and Thursday are not counted as missed

#### Scenario: Same answer on every device
- **WHEN** two devices hold the same series and records
- **THEN** both show the same streak, since it is a function of the rule, the due date and the records alone

#### Scenario: Done after midnight with a day start
- **WHEN** the day start is `04:00`, a habit with `every day` is due on the 14th, and the user completes it at 01:30 on the 15th
- **THEN** the record is for the 14th, the series is due on the 15th, the 14th shows as done, the streak counts it, and the 15th is pending and not at risk until 04:00 has passed on the 16th

#### Scenario: Midnight default is unchanged
- **WHEN** the day start is `00:00`
- **THEN** "at risk" and the month grid's today are those of the calendar date, as before

#### Scenario: Moved occurrence counts on its own day
- **WHEN** a habit with `every mon, wed, fri` had Wednesday's occurrence moved to Thursday and completed there, and is now due Friday
- **THEN** the month grid shows Wednesday as done and Thursday as unscheduled, and the streak counts Wednesday

#### Scenario: Done ahead of time
- **WHEN** a habit with `every day` is due the 14th and the user completes the 15th's occurrence early
- **THEN** the 15th shows as done in the grid, the streak is unchanged until the 14th is done, and completing the 14th moves the series to the 16th

### Requirement: Month history
The detail panel of a habit SHALL show a grid of one month's days, starting with the current month, navigable to other months with buttons and the keyboard. Each scheduled day SHALL read as done, tiny, skipped, missed (scheduled before the current occurrence, no record), pending or upcoming; unscheduled days are blank. Colours SHALL come from the design tokens, states SHALL also differ by glyph, and each day's state SHALL be exposed to assistive technology. The grid is local. While Habits is on, a scheduled day before the current occurrence, in the grid or in the thread, SHALL open Done, Tiny, Skipped and Clear: Done, Tiny and Skipped SHALL write that date's occurrence record (the derived id, `completed_at`, `skipped` and `tiny` as chosen) without moving the series, and Clear SHALL tombstone it so the day reads as missed; each SHALL work offline with one Undo and converge like any occurrence record. While a habit is overdue, its current occurrence and the scheduled days after it up to the day before the logical today SHALL open Done, Tiny and Skipped too, and Clear only where a record exists. On a later day they SHALL write that day's record without moving the series. On the current occurrence, for a habit without a target or an amount, they SHALL act on it as on its own day: the record is written and the series moves to its next scheduled date without a record. That date may still be before the logical today, but the series SHALL NOT pass the logical today without a record. The habits route, the CLI, MCP's `log_habit` and routines SHALL log these days the same way. A date before the series' first scheduled date or after the logical today SHALL not be editable, and the logical today stays with the check-in. On screen, in the grid, the thread, the week board, the year and the day's counts, those open days of an overdue habit SHALL read as missed and its logical today as pending, as for a habit that is not overdue, while its streaks and numbers keep counting the current occurrence as pending.

#### Scenario: October at a glance
- **WHEN** a habit with `every weekday` was done on every weekday of October up to the 13th except the 6th, which was skipped, and the user opens it on the 14th
- **THEN** the grid marks 1, 2, 5, 7–9, 12 and 13 as done, the 6th as skipped, weekends blank, the 14th as pending and the later weekdays as upcoming

#### Scenario: Previous month offline
- **WHEN** the device is offline and the user moves to September
- **THEN** September renders from the records already on the device, with no request

#### Scenario: Screen reader
- **WHEN** a screen reader user moves through the grid
- **THEN** each day is announced with its date and state, such as "6 October, skipped"

#### Scenario: Fill in a forgotten day
- **WHEN** Read is due today and yesterday was missed because the user forgot to tick it, and they choose Done on yesterday
- **THEN** yesterday shows as done, the streak and kept count it, the series is still due today, and one Undo clears it

#### Scenario: Clear a wrong tick
- **WHEN** the user chooses Clear on a day that was marked done by mistake
- **THEN** the day reads as missed, it leaves Completed, and the record is a tombstone in the export

#### Scenario: Edited on two devices
- **WHEN** device A marks the 9th as done and device B marks it as skipped, both offline, and both sync
- **THEN** every device holds one record for the 9th in the state written with the greater timestamp

#### Scenario: Fill in an overdue habit
- **WHEN** Stretch, `every day`, was last checked in on Sunday and stands on Monday, today is Wednesday, and the user chooses Done on Tuesday and then on Monday in the grid
- **THEN** before that, Monday and Tuesday read as missed and today as due; Tuesday becomes done and Stretch still stands on Monday; then Monday is done and Stretch is due today, not late; each change has one Undo, and Clear is not offered on Monday or Tuesday before they hold a record

#### Scenario: Logged by date through the route
- **WHEN** a script posts `{"date": "<Monday>", "state": "skipped"}` to Stretch's log route while Stretch stands on Monday, today is Wednesday and Tuesday is done
- **THEN** Monday is skipped and Stretch is due today, not tomorrow

### Requirement: Habits in lists and the detail panel
A habit SHALL be an ordinary row in Upcoming, its project and saved views, with a streak chip next to the repeat indicator, and in Today as specified in "Habits strip in Today". While Habits is off, the chip SHALL not be shown. While Habits is not on, the detail panel SHALL show the habit switch, the current and best streak, the month history and the existing Skip control together under the repeat rule, all reachable with the keyboard; while Habits is on, a habit series SHALL open its habit page instead (see "Habit page"), and the task page reached through Open as a task SHALL show the same habit section with the measure and strength, the tiny version, the anchor and Graduate. The Habits screen is the built-in view of habits; the `habit` filter keyword still lists habits.

#### Scenario: Streak chip
- **WHEN** Upcoming lists a habit with a streak of 12
- **THEN** its row shows the repeat indicator and a chip reading 12 with an accessible name "12-day streak"

#### Scenario: Habits view from a query
- **WHEN** the user saves the query `habit` as a view named "Habits"
- **THEN** the view lists every open habit, with its streak chip

#### Scenario: No chip while off
- **WHEN** Habits is off and a project lists a habit
- **THEN** its row shows the repeat indicator and no streak chip

### Requirement: Integrations complete a habit like any task
Completing a habit through the REST API, CalDAV or an assistant tool SHALL record a done occurrence and move the series exactly as for any recurring task, without knowing about habits. The REST API SHALL accept and return `habit`, `habit_tiny` and `habit_anchor` as task fields; assistant tool results SHALL carry `habit: true` for a habit. Skipping, logging the tiny version and editing a past day SHALL be possible through the habits route, the CLI, MCP's `log_habit` and routines, always as the app does them; CalDAV SHALL only complete.

#### Scenario: Completed through the API
- **WHEN** a script patches a habit's `completed_at` through `/api/v1/tasks/{id}`
- **THEN** the day is recorded as done, the series moves on, and the device's streak counts it after sync

#### Scenario: Invalid flag value
- **WHEN** a client submits `"habit": "yes"` through the API or the sync endpoint
- **THEN** the write is rejected as invalid and the task is unchanged

#### Scenario: Skip through the API
- **WHEN** a script posts `{"state": "skipped"}` to the log route of Read
- **THEN** today's record is skipped, the series moves on, and the streak is unbroken

### Requirement: Habit history across a split
For a habit whose series was split (OpenSpec `recurring-tasks`, "Pieces of one lineage"), the scheduled dates SHALL be, for each piece, the dates its rule produces within the piece's range, plus every date with a record of any piece of the lineage. The current and best streaks and the month history SHALL be computed over the lineage as over one series, on the device only, so every device with the same rows shows the same values. A piece SHALL inherit the habit flag at the split.

#### Scenario: Gym days change mid-month
- **WHEN** a habit `every mon, wed, fri` has done records for every scheduled day up to Monday the 19th, is split from Tuesday the 20th to `every tue, thu`, and the 20th is done
- **THEN** the streak counts the days before and after the split as one chain, and the month grid shows Mondays, Wednesdays and Fridays as scheduled up to the 19th and Tuesdays and Thursdays from the 20th

#### Scenario: Same streak on two devices
- **WHEN** two devices hold the same lineage and records
- **THEN** both show the same current and best streak

### Requirement: Habits switch
Each user SHALL have the preference `habits`, an additive user_prefs field: empty means not decided, `on` means on, `off` means off, and a client SHALL keep any other value unchanged and read it as not decided. It SHALL be written as an operation, synced to that user's devices only, editable offline and converging by last-writer-wins. Settings → General → Features SHALL show **Habits** as a switch. A user whose preference is not decided and who holds at least one open habit SHALL be treated as on without anything being written.

While not decided, the app SHALL show no Habits screen, strip or **New habit**, and SHALL keep the **Track as a habit** switch in the repeat editor and the switch on Features. Turning on **Track as a habit**, or the switch, SHALL write `on`, and the app SHALL say once, in place, that Habits is on, where to find it and where to turn it off.

While off, the app SHALL show no habit control anywhere: no Habits screen or destination, no Today strip, no **New habit**, no **Make it a habit**, no **Track as a habit**, no streak chip and no habit section in the task page. A habit SHALL then read as a plain repeating task. Turning the switch off SHALL write no operation on any task; completing or skipping a habit while off SHALL keep writing its occurrence records as before, so turning it on again shows an unbroken history. Habits SHALL stay in the export, REST, the CLI and MCP whatever the switch says.

#### Scenario: A new account sees nothing
- **WHEN** a user who has never had a habit opens Today, the sidebar and a task's menu
- **THEN** nothing about habits is shown, and the repeat editor of a task with `every day` offers **Track as a habit**

#### Scenario: Turned on by using it
- **WHEN** that user turns on **Track as a habit** on "Run" with `every day`
- **THEN** `habits` becomes `on`, a single message says Habits is on with a link to the Habits screen and to Features, and the Today strip appears

#### Scenario: An existing habit keeps everything
- **WHEN** a user upgrades with one habit and an empty preference
- **THEN** they see the Habits screen, the strip and the chip, and no operation is written

#### Scenario: Off means off
- **WHEN** a user with three habits turns the switch off
- **THEN** no screen, strip, chip, menu item or switch about habits is shown anywhere, the three tasks show as repeating tasks, and no operation is written on them

#### Scenario: History keeps going while off
- **WHEN** Habits is off, the user completes "Run" on three days, and turns Habits on again
- **THEN** the three days show as done in its thread and grid, and the streak counts them

#### Scenario: Switched on two offline devices
- **WHEN** device A turns Habits off and device B turns it on, both offline, and both sync
- **THEN** both show the state written with the greater timestamp

### Requirement: Habits screen
While Habits is on, the app SHALL offer a **Habits** screen as the home of the sidebar's Habits space (`app-shell` "Sidebar spaces"), opened from the space switch, the space's **Habits** row, `g` then `Shift+H` and the command palette; it SHALL NOT be a destination of the More group nor a promotable destination. It SHALL list every open habit the user can see, grouped by part of the day (Morning, Afternoon, This Evening, then Any time), each as one row with the habit's colour, title, anchor, a thread of the last seven days, its measure and a check button for the current occurrence. A row SHALL keep the title on one line, cut with an ellipsis when it does not fit, with the full title in the tooltip and the accessible name; below 640 px the thread SHALL take a second line under the title while the measure and the button stay on the first. Every row SHALL have a check button: for a habit whose current occurrence is later than today, it SHALL check in that occurrence early, exactly as completing the task does, and its accessible name SHALL name the date. The title SHALL open the habit page. Graduated habits SHALL follow in a folded **Graduated** group. The screen SHALL render from the device's rows only, offline too, and SHALL be reachable and operable with the keyboard alone. With no habit, it SHALL show a gallery of six starters (each with an icon, a title and a short cadence, such as Drink water, Read 10 minutes, Walk after lunch) that each open **New habit** filled in, a **Create custom** action that opens an empty **New habit**, and no illustration.

#### Scenario: A morning at a glance
- **WHEN** the user has "Run" (Morning, `every mon, wed, fri`), "Read" (This Evening, `every day`) and a graduated "Floss", and opens Habits on a Wednesday
- **THEN** Morning lists Run with Monday done and Wednesday as today, This Evening lists Read with seven days, and a folded Graduated group lists Floss

#### Scenario: Check in from the screen
- **WHEN** the user presses the check button of Run, or Space on its focused row
- **THEN** the current occurrence is completed exactly as completing the task would, today's day fills in the thread, and one Undo reverts it

#### Scenario: A long title
- **WHEN** a habit is titled "Practise the Bach cello suite in G major, first movement" on a 375 px screen
- **THEN** its row shows one line of title ending in an ellipsis, the measure and the check button beside it, and hovering or focusing the title shows the full title

#### Scenario: Not due today
- **WHEN** Run repeats `every mon, wed, fri` and today is Tuesday
- **THEN** Run's row has a check button named "Check in Run early (Wednesday 12 November)"

#### Scenario: Offline
- **WHEN** the device is offline and the user opens Habits and checks in Read
- **THEN** the screen renders from local rows, the day fills in at once, and the record reaches the other devices on the next sync

#### Scenario: Not in More
- **WHEN** Habits is on and the user opens the sidebar's More group in the Tasks space
- **THEN** More has no Habits entry, and the space switch has a Habits option

#### Scenario: Not while off
- **WHEN** Habits is off and the user opens the Habits address or presses `g` then `Shift+H`
- **THEN** the shortcut does nothing, the space switch has no Habits option, and the address shows that Habits is off with a link to How you work

#### Scenario: Starters on an empty Habits screen
- **WHEN** the user has no habit and opens Habits
- **THEN** six starter cards are shown, choosing "Drink water" opens New habit with the title "Drink water" filled in, and "Create custom" opens an empty New habit

### Requirement: Habits strip in Today
While Habits is on, Today SHALL show its habits as pills above its first task group, except on a phone, where they are one row (phone-ui "Habits as one row on Today") and the rest of this requirement applies to the wide list only, under a quiet "Habits" link that opens the Habits screen, without a group heading, count or fold. A pill SHALL stand for each habit whose current occurrence is due on the logical today or earlier and is not done, in part-of-the-day order. A habit done today SHALL stay until the day ends, its pill tinted with its hue. A pill SHALL be one line: the habit's day mark in its hue, small, as on the Habits screen (an empty ring while due, filled with a check when kept, half filled for the tiny version, and filled by its share of the day's amount for an amount habit), then the whole title, without a border. The measure with its span ("5 of last 7", "Back on track", "2 of 3 this week", "3 of 8 glasses") SHALL not be drawn on the pill; it SHALL be the pill's tooltip and be read to assistive technology. The mark SHALL check in the habit with one Undo. On a kept habit it SHALL be a pressed toggle that takes the check-in back. On an amount habit it SHALL add a step and be named for it, the unit named only for a step of more than one ("Add one to Water", "Add 2 glasses to Water"). The rest of the pill SHALL open the habit page, and both SHALL be reachable with the keyboard. Each pill SHALL be as wide as its mark and title need, and the pills SHALL flow along the row in part-of-the-day order and wrap onto more rows, so every habit shows; a title SHALL be cut only when it is wider than the list. Those habits SHALL then not be listed among Today's task rows, and SHALL not count toward the Today limit, as before. When no habit is due or done today, the row SHALL not be shown. While Habits is not decided or off, habits SHALL be ordinary Today rows, as before. The pills SHALL render from the device's rows and tallies only, offline too.

#### Scenario: No habit shown twice
- **WHEN** Habits is on and Read is due today
- **THEN** Read is a pill in Today's habits and not a row among Today's tasks

#### Scenario: A weekly habit on another day
- **WHEN** Run repeats `every mon, wed, fri` and today is Tuesday
- **THEN** Run has no pill

#### Scenario: Through to Habits
- **WHEN** the user presses "Habits" above the pills
- **THEN** the Habits screen opens

#### Scenario: Kept today
- **WHEN** the user presses the ring on Read's pill
- **THEN** Read is checked in with one Undo, its ring fills with a check, its pill takes Read's tint and stays there until the day ends, and pressing the ring again takes the check-in back

#### Scenario: An amount on its way
- **WHEN** Water's goal is 8 glasses and 3 are logged today
- **THEN** Water's ring is filled by three eighths, its pill's tooltip reads "3 of 8 glasses", and its ring is named "Add one to Water"

#### Scenario: A laptop
- **WHEN** seven habits are due today and the list is 950 px wide
- **THEN** all seven show as one-line pills in part-of-the-day order, each as wide as its title, the ones that do not fit on the first row on a second row

#### Scenario: A long title and a weekly count
- **WHEN** "Lift at the gym after work and stretch" is due today, with 1 of its 4 times this week kept
- **THEN** its pill shows the whole title on one line, and its tooltip reads "1 of 4 this week"

#### Scenario: Narrow screen
- **WHEN** nine habits are due today and the list is 500 px wide
- **THEN** all nine show as pills over a few rows, and there is no "+N" link

#### Scenario: What is left
- **WHEN** eight habits are due today on a 500 px wide list and three of them are kept
- **THEN** all eight show as pills, the three kept ones tinted with their hues, and no "+N" link counts what is left

#### Scenario: A phone shows one row
- **WHEN** Habits is on and Read and Stretch are due today on a 390 px phone
- **THEN** Today shows one row "Habits" reading "0 of 2" above its tasks, no habit pills, and Read and Stretch are not task rows

### Requirement: New habit and Make it a habit
While Habits is on, **New habit** on the Habits screen and in the command palette, and **Make it a habit** in a task's menu and its page, and **Edit** on a habit's page SHALL open one form in a side sheet with the title, how often (Every day, Specific days of the week, times per week, times per month, Every few days with a number of days from 1 to 365, or any rule typed as in the repeat editor), the tiny version, the routine trigger, the part of the day and the colour, and create or change the task in one batch of operations with one Undo. The primary action SHALL stay in the sheet's footer. For a daily habit the form SHALL offer an optional daily target with its unit; an amount step SHALL appear on its own row only once a target is entered. The part of the day SHALL be chosen from four labelled tiles (Morning, Afternoon, Evening, Any time). The Tiny version and Routine trigger labels SHALL each have a "?" control that shows a one-line explanation in a tooltip on hover and on keyboard focus. The form SHALL show no other task field and SHALL offer no example text to tap; its fields SHALL carry placeholders only. A new habit SHALL have no project unless one is chosen. **Make it a habit** on a task with a calendar rule SHALL keep that rule; on a task without one it SHALL propose `every day`; a task with a rule and no due date SHALL get its first date from the rule; on a task with a completion-relative rule it SHALL keep that rule, with Every few days chosen when it counts days; an avoidance habit SHALL ask for a calendar rule first. Everything SHALL work offline and converge as ordinary field operations.

#### Scenario: Create in one step
- **WHEN** the user chooses New habit, types "Read", picks Every day, the tiny version "One page", the routine trigger "After dinner" and This Evening, and confirms
- **THEN** one task "Read" with `every day`, `habit` true, that tiny version, anchor and part of the day exists, and it is listed under This Evening

#### Scenario: From a one-off task
- **WHEN** the user chooses Make it a habit on "Stretch", which has no rule
- **THEN** the form proposes Every day, and confirming sets the rule and the flag in one Undo

#### Scenario: What tiny means
- **WHEN** the user focuses the "?" after Minimum on hard days (tiny version)
- **THEN** a tooltip reads "A 2-minute fallback that still counts and keeps your streak alive when energy is low."

#### Scenario: Daily target step appears with a target
- **WHEN** the user leaves the daily target empty
- **THEN** no step field is shown, and once the user enters a target such as 8 glasses, the step field appears on its own row, labelled "Each check-in adds", with no second input beside the unit

#### Scenario: From a completion-relative task
- **WHEN** the user chooses Make it a habit on "Water the plants" with `every 3 days after completion`
- **THEN** the form shows Every few days with 3 days, and confirming makes it a habit with that rule

#### Scenario: Every few days
- **WHEN** the user creates "Stretch" with Every few days and 2
- **THEN** the habit's rule is `every 2 days after completion` and its page reads "Every 2 days after the last time"
</contents>

### Requirement: Forgiving measure and strength
For a habit, the device SHALL compute, from the series, its records and the logical today only: **kept**, the number of the last seven scheduled dates before the current occurrence that have a done record (tiny included), shown as "N of M"; **strength**, from 0 to 100, an exponential moving average over the scheduled dates in which a done or tiny day adds, a skipped day leaves the value unchanged and a missed day lowers it, so that one miss after a long run lowers it by a few points only; **at risk**, true when the two latest scheduled dates before the current occurrence are both missed; and **back on track**, true when the latest scheduled date is done after a run of at least two missed dates. The current and best streaks SHALL stay as specified. The Habits screen and the strip SHALL show kept, the habit's page SHALL show strength, kept and both streaks; no screen SHALL use a danger colour for a missed day. Every device with the same rows SHALL show the same values, and test vectors SHALL pin them.

#### Scenario: One miss barely moves strength
- **WHEN** a habit with `every day` was done for the last 60 days except yesterday
- **THEN** kept reads "6 of 7", strength drops by less than ten points from the day before, and the habit is not at risk

#### Scenario: Two misses in a row
- **WHEN** the same habit is missed on two scheduled dates in a row
- **THEN** it is at risk, and its thread thins between those dates without a danger colour

#### Scenario: Back on track
- **WHEN** it is then done on the next scheduled date
- **THEN** the row says "Back on track" and at risk is false

#### Scenario: Same numbers everywhere
- **WHEN** two devices hold the same series and records
- **THEN** both show the same kept, strength and streaks

### Requirement: Tiny version and anchor
A task SHALL have two additive text fields, `habit_tiny` and `habit_anchor`, empty by default, user-written content (encrypted on an end-to-end encrypted account), editable offline and converging by last-writer-wins. An occurrence record SHALL have an additive boolean `tiny`, default false. Logging the tiny version (the check button's menu, a long press, or `Shift+Space` on a focused habit) SHALL complete the occurrence exactly as completing it does and set `tiny` true in the same batch; a tiny day SHALL count as done for kept, strength and streaks and show half filled. The anchor SHALL show under the habit's title on the Habits screen and its page. A reminder of a habit with a tiny version SHALL name it ("Read: one page is enough").

#### Scenario: A tiny day counts
- **WHEN** the user logs the tiny version of Read today
- **THEN** today shows half filled, kept and the streak count it, and Completed lists it like any completion

#### Scenario: Tiny on one device, full on another
- **WHEN** device A logs today's Read as tiny and device B completes it, both offline, and both sync
- **THEN** every device holds one record for today, done, whose `tiny` value is the one written with the greater timestamp

#### Scenario: Reminder text
- **WHEN** a reminder fires for Read, whose tiny version is "One page"
- **THEN** the notification reads "Read" with "One page is enough" as its body

### Requirement: Graduate a habit
A task SHALL have the additive field `habit_graduated_at`, a timestamp or null, converging by last-writer-wins. **Graduate** on a habit's page SHALL set it, offline, with Undo; while it is set the habit SHALL be in no list, view, strip, calendar projection, reminder or Today limit, keep every record, and appear only in the Habits screen's Graduated group with how long it was kept ("Kept for 94 days"). **Resume** SHALL clear it, and the series SHALL continue from its next scheduled date on or after the logical today, writing no record for the days in between. Graduation SHALL not complete or delete the task.

#### Scenario: Floss has stuck
- **WHEN** the user graduates Floss after 94 kept days
- **THEN** Floss leaves Today, Upcoming, the calendar and its project's list, fires no reminder, and the Graduated group shows "Kept for 94 days"

#### Scenario: Resume after a month
- **WHEN** the user resumes Floss 30 days later
- **THEN** Floss is due today, the 30 days show as unscheduled rather than missed, and the old history is still there

#### Scenario: Graduated offline
- **WHEN** the device is offline and the user graduates Floss
- **THEN** it leaves every list at once, and the other devices follow on the next sync

### Requirement: Habit visual language
Each habit SHALL show one of the 12 palette hues: its own colour (`habit_color`, an additive task field, a palette colour or empty, not content, converging by last-writer-wins) when set, otherwise the hue of its project when it has one, otherwise one derived from its id, so every device shows the same hue. The thread SHALL draw each scheduled day of the last seven as a mark (filled for done, half filled for tiny, a dash for skipped, empty for missed, a ring for today) joined by a solid line between consecutive kept days, a dotted line across a skip and no line across a miss; unscheduled days SHALL be blank. Marks SHALL differ by shape as well as colour, each day SHALL be announced with its date and state, every colour SHALL come from the design tokens and pass the contrast checks in every built-in theme, light and dark, at 360 px. Checking in SHALL play the completion moment (the ring closes, the mark fills, the line reaches today, the number changes) within the existing 400 ms motion step, with the haptic tick where available, and reduced motion SHALL show the end state at once. There SHALL be no confetti, badges, points or emoji.

#### Scenario: Own colour
- **WHEN** the user picks green for Read, which is in a blue project
- **THEN** Read shows green on the Habits screen, in Today and on its page on every device, and Automatic gives it blue again

#### Scenario: A week with a skip and a miss
- **WHEN** Read was done Monday and Tuesday, skipped Wednesday, missed Thursday and done Friday, and today is Saturday
- **THEN** Monday and Tuesday are filled and joined, a dotted line crosses Wednesday's dash, Thursday is an empty mark with no line on either side, Friday is filled, and Saturday is a ring

#### Scenario: Screen reader
- **WHEN** a screen reader user moves through Read's thread
- **THEN** each day is announced with its date and state, such as "Wednesday 11 November, skipped"

#### Scenario: Reduced motion
- **WHEN** the system asks for reduced motion and the user checks in
- **THEN** the filled mark, the line and the new number appear without animation

### Requirement: Habit page
While Habits is on, a habit SHALL open a page of its own at `/habits/<id>` from its row, Today's strip and links, and wherever its task page or panel would open for an open habit series. The page SHALL show a way back to Habits, the title, one line with how often, the part of the day and the anchor, the tiny version, strength, kept and both streaks, today's log row, the month history with editable past days, and a menu with Edit, Graduate or Resume, Open as a task, Stop tracking as a habit and Delete. Today's log row SHALL come first in the page, at every width, and SHALL hold a Check in button for the current occurrence and, beside it, **Tiny version** while the occurrence is not kept and the habit has no amount, and **Skip**, named Skip this day in its tooltip, where "Skip this day" offers it; once kept, it SHALL hold Done today alone. Tiny version SHALL log the tiny version as "Tiny version and anchor" specifies, and its tooltip SHALL name the habit's tiny version when it has one. A graduated habit SHALL show no log row. The page's menu SHALL not repeat Tiny version or Skip this day. The page SHALL show no task-only fields (sections, deadlines, estimates, dependencies, subtasks) and no task-series wording such as the past-occurrences scope note. **Open as a task** SHALL show the task's ordinary page. An occurrence record SHALL still open as a task. The page SHALL render from the device's rows only, offline too, and be operable with the keyboard alone.

#### Scenario: Open a habit
- **WHEN** the user opens Read from the Habits screen
- **THEN** the address is `/habits/<id>` and the page shows "Every day · This Evening · After dinner", the tiny version, its numbers, Check in and the month history, and no section, deadline or estimate field

#### Scenario: From a link or search
- **WHEN** the user opens Read from search or a link to its task
- **THEN** the habit page is shown, and Open as a task in its menu shows the full task page

#### Scenario: Edit
- **WHEN** the user chooses Edit, changes the title to "Read a book" and saves
- **THEN** the series has the new title in one batch with one Undo, and no question about past occurrences is asked

#### Scenario: Three ways to log today
- **WHEN** the user opens Read, due today and not yet kept, whose tiny version is "One page"
- **THEN** Check in, Tiny version and Skip stand side by side at the top of the page, Tiny version's tooltip reads "Log the tiny version: One page", Skip's reads "Skip this day", and the menu offers neither

#### Scenario: Log the tiny version from the page
- **WHEN** the user presses Tiny version on Read's page
- **THEN** today reads tiny, Read moves on as for a check-in, the row shows Done today alone, and one Undo takes it back, offline too

#### Scenario: Skip from the page
- **WHEN** the user presses Skip on Run's page on a Wednesday
- **THEN** Wednesday reads skipped, Run's streak holds, and Run is due on Friday

#### Scenario: A target habit's page
- **WHEN** the user opens Gym, "3 times a week", not yet checked in today
- **THEN** the row shows Check in and Tiny version, and no Skip

### Requirement: The habit's note
A habit's own note SHALL be its task note, shown first on the habit's page while Habits is on, written, linked, searched and synced exactly as any task note, offline included. An occurrence record of a habit SHALL not copy the habit's note when it is written, on any device or on the server, so a day's note starts empty; records written before this change keep what they hold.

#### Scenario: Why I run
- **WHEN** the user writes "Training for the 10k in March" in Run's note
- **THEN** it shows at the top of Run's page and in note search, and no occurrence record of Run holds that text

#### Scenario: Completed on the server
- **WHEN** a script completes Run through the API
- **THEN** the record written by the server has an empty note

### Requirement: Check-in notes
While Habits is on, checking in a habit from the Habits screen, the Today strip or its page SHALL open a single "How did it go?" line in place, without moving focus from the list for keyboard users until they press Tab; typing and pressing Enter SHALL save the text as the note of that day's occurrence record, and Escape, or leaving it, SHALL write nothing. A past day in the thread or the month grid SHALL offer **Note** to add or change that day's note; for a day without a record it SHALL first ask for its state. A check-in note SHALL be ordinary task note content: formatted, able to hold `[[` links, found by note search with the habit's title and the date, encrypted on an end-to-end encrypted account, editable offline and converging as task notes do. Logging a check-in through the API, CLI or MCP SHALL write no note unless one is given.

#### Scenario: A line after the run
- **WHEN** the user checks in Run and types "5k, knee a bit sore" and presses Enter
- **THEN** today's record of Run holds that note, the day shows a note mark, and one Undo removes the note and keeps the check-in

#### Scenario: Nothing to say
- **WHEN** the user checks in Read and presses Escape on the line
- **THEN** only the check-in is written

#### Scenario: A note for yesterday
- **WHEN** the user chooses Note on yesterday's done day of Run and writes "Easy pace"
- **THEN** yesterday's record holds the note and the streak is unchanged

#### Scenario: Two devices
- **WHEN** two offline devices each add a note to the same day's record and both sync
- **THEN** every device shows the same note, merged as concurrent edits of one task note merge

### Requirement: Check-ins on the habit's page
A habit's page SHALL list its records that have a note under **Check-ins with a note** (its count read as "{n} check-in with a note" or "{n} check-ins with a note"), newest first, each with its date, its state (done, tiny or skipped) and the note, paged by 20, rendered from the device's rows, offline too. Each entry SHALL open that day's note for editing. Days with a note SHALL show a small mark in the thread and the month grid, announced as part of the day ("Monday 9 November, done, with a note").

#### Scenario: A month of runs
- **WHEN** Run has 12 records with a note in October
- **THEN** the page lists them newest first, its heading reads "Check-ins with a note" with count "12", and the grid marks those 12 days

#### Scenario: Screen reader
- **WHEN** a screen reader user reaches a day with a note in the grid
- **THEN** it is announced with its date, its state and "with a note"

### Requirement: Habit numbers on the server
The server SHALL compute a habit's scheduled dates, day states, kept, strength, streaks, at risk and back on track with the same rules as the devices, from the series, its lineage and its records and the user's logical today (their day start and time zone), pinned by the same test vectors, so the server, every device and every tool give identical numbers for the same rows. It SHALL need no content, so it works on end-to-end encrypted accounts. Numbers SHALL reflect only synced rows, and every answer that carries them SHALL carry the server time.

#### Scenario: Same numbers
- **WHEN** the shared habit vectors are run by the Go and the TypeScript code
- **THEN** every vector gives the same states and numbers on both sides

#### Scenario: Not yet synced
- **WHEN** a device checked in Run offline and has not synced
- **THEN** the server's numbers do not include that day until the device syncs

### Requirement: Habits route
`GET /api/v1/habits` SHALL list the user's open habits (graduated ones with `?graduated=true`) with the fields of `list_habits`; `GET /api/v1/habits/{id}` SHALL return one habit with its days for `from` and `to` as `get_habit` does. `POST /api/v1/habits/{id}/log` with `{date?, state, note?}` SHALL behave as `log_habit` and answer the updated habit, through the op log, so scripts and shortcuts can log a habit without knowing about occurrence records. The routes SHALL require a signed-in session or a token: `read` tokens only on `GET`, `agent` tokens only while assistant writes are allowed. They SHALL answer 401 without credentials, 403 `insufficient_scope` for a `read` token on `POST`, 404 `not_found` for an id the user cannot see, 400 `not_a_habit` for a task that is not a habit, and 400 `invalid_input` for a missing or unknown state, a date after today or a date before the lineage's first scheduled date.

#### Scenario: A phone shortcut logs water
- **WHEN** a shortcut posts `{"state": "done"}` to the log route of Water with a `full` token
- **THEN** today's record is done, the series moves on, and the answer carries the new kept and strength

#### Scenario: Not signed in
- **WHEN** the log route is called without a session or token
- **THEN** it answers 401 and nothing is written

#### Scenario: Read token writes
- **WHEN** a `read` token posts to the log route
- **THEN** it answers 403 `insufficient_scope` and nothing is written

#### Scenario: Bad state
- **WHEN** a client posts `{"state": "maybe"}`
- **THEN** it answers 400 `invalid_input` naming `state`, and nothing is written

### Requirement: Habits in the CLI
`ot habits` SHALL list habits with kept and strength, `ot habits show <id|title>` SHALL print one habit's last 31 days, and `ot habits log <id|title> [--date D] [--tiny|--skip|--clear] [--note text]` SHALL log through the habits route, each with `--json`.

#### Scenario: Log from the terminal
- **WHEN** the user runs `ot habits log Run --note "5k"`
- **THEN** today's Run is done with that note and the command prints the new kept and strength

### Requirement: Target habits
A task SHALL have the additive fields `habit_target` (a whole number, 0 for none, at most 31) and `habit_period` (`""`, `week` or `month`), converging by last-writer-wins and editable offline. A habit with a target and a period SHALL have the rule `every day`; it SHALL be offered (in the Today strip and as pending on the Habits screen) on every day of a period until the period holds `habit_target` done records (tiny included), and then rest until the next period begins. A period SHALL begin on the user's first day of the week, or on the first of the month, in their logical today. Days of a target habit SHALL never read as missed. Kept SHALL read "N of T this week" (or "this month"); a period is **met** when it holds at least the target. Strength SHALL be computed over periods with each period adding the share of the target it holds, at most one; the current and best streaks SHALL count consecutive met periods, the current period not counted until met or over. A past period that was not met and holds a skipped day (an [away period](away.md) or a skipped record written through the API) SHALL count as neither met nor not met: it SHALL not break or extend a streak, move strength or count toward at risk; a period that met its target SHALL count as met whatever else it holds. **At risk** SHALL be true when the days left in the current period are fewer than the done records it still needs, or when the two latest periods were both not met. Skipping SHALL not be offered for a target habit.

#### Scenario: Gym three times a week
- **WHEN** Gym has a target of 3 per week, the week starts on Monday, and the user checked in on Monday and Thursday
- **THEN** on Friday Gym is offered and reads "2 of 3 this week", Tuesday and Wednesday read as rest days, not missed

#### Scenario: Target met
- **WHEN** the user checks in Gym on Friday
- **THEN** Gym reads "3 of 3 this week", leaves the Today strip until Monday, and the week counts toward the streak once it is over

#### Scenario: Can't make it any more
- **WHEN** it is Sunday and Gym holds one check-in this week
- **THEN** Gym is at risk, shown without a danger colour

#### Scenario: Same week on two devices
- **WHEN** two offline devices each check in Gym on a different day and both sync
- **THEN** every device reads "2 of 3 this week"

#### Scenario: A week away
- **WHEN** Gym has a target of 3 per week, the user met it in the four past weeks except the third, and sets Away for that third week afterwards
- **THEN** Gym's current streak is 3

### Requirement: Amount habits
A task SHALL have the additive fields `habit_amount` (a positive number, 0 for none), `habit_unit` (text, user-written content) and `habit_step` (a positive number, 1 by default), converging by last-writer-wins and editable offline. For an amount habit, the check button SHALL add `habit_step` to the day's amount and show "N of A unit"; a day whose amount reaches `habit_amount` SHALL be done and complete the occurrence as a check-in does, a day with a positive amount below it SHALL be a **partial** day that counts as tiny for kept, strength and streaks and shows the share filled, and a day with none SHALL follow the habit's schedule as before. A menu on the button SHALL subtract a step or set an exact amount. The day's amount SHALL be the sum of the tallies of every device (see "Exact amounts across devices"). Amounts SHALL be editable on past days like any state.

#### Scenario: Eight glasses
- **WHEN** Water has an amount of 8 glasses and the user presses its check button five times today
- **THEN** it reads "5 of 8 glasses", today shows five eighths filled and counts as kept, and Completed does not list it yet

#### Scenario: Reaching the amount
- **WHEN** the user presses it three more times
- **THEN** it reads "8 of 8 glasses", today is done, and the occurrence is completed as any check-in

#### Scenario: Fixing a mistake
- **WHEN** the user chooses Subtract on "8 of 8 glasses"
- **THEN** it reads "7 of 8 glasses", today is partial again, and the completion is undone

### Requirement: Exact amounts across devices
Each device SHALL record its additions to a day as a `habit_tally` row naming the habit series and the day, with a name-based id derived from the series, the day and the device id, holding its own count, so that devices never write each other's rows; the day's amount SHALL be the sum of the day's live tallies. A tally SHALL follow its habit's sharing, export, trash and end-to-end encryption rules (the count is not content). Setting an exact amount on a device SHALL set its own tally to the exact amount minus the other devices' counts, never below zero. The server, the API and MCP SHALL report the sum.

#### Scenario: Two phones, offline
- **WHEN** phone A adds two glasses and phone B adds three glasses to today's Water, both offline, and both sync
- **THEN** every device and the server read "5 of 8 glasses"

#### Scenario: Export
- **WHEN** the user downloads the JSON export
- **THEN** each day's tallies are present with their series, day, device and count

### Requirement: Targets and amounts in tools and routes
`list_habits`, `get_habit`, `GET /api/v1/habits` and `GET /api/v1/habits/{id}` SHALL carry `target`, `period`, `amount`, `unit` and, per day, the day's amount; `log_habit` and `POST /api/v1/habits/{id}/log` SHALL accept `amount` (added as the calling client's own tally, or `set_amount` for an exact value) for an amount habit and answer 400 `invalid_input` naming `amount` for a habit without one or a negative value. The server's numbers SHALL include periods and partial days with the same vectors as the devices. `create_tasks`, `update_tasks` and the New habit form SHALL accept a target with its period, and an amount with its unit and step.

#### Scenario: Log water from a shortcut
- **WHEN** a shortcut posts `{"amount": 1}` to Water's log route twice
- **THEN** today reads "2 of 8 glasses" on the server and on every device after sync

#### Scenario: Amount on a plain habit
- **WHEN** a client posts `{"amount": 1}` to the log route of Read, which has no amount
- **THEN** it answers 400 `invalid_input` naming `amount`, and nothing is written

#### Scenario: Not signed in
- **WHEN** the log route is called with an amount and no credentials
- **THEN** it answers 401 and nothing is written

### Requirement: Targets and amounts on screen
The New habit form's How often SHALL offer "Times per week" and "Times per month" with the number, and an **Amount** choice with the number, the unit and the step. The thread of a target habit SHALL show the current week (or month) as one bar divided into the target's parts, filled for done check-ins, and earlier periods as met or not met; the thread of an amount habit SHALL fill each day by its share. Both SHALL use the visual language of "Habit visual language", differ by shape as well as colour, and announce their state ("This week, 2 of 3", "Today, 5 of 8 glasses").

#### Scenario: Read a target bar
- **WHEN** a screen reader user reaches Gym's thread after two check-ins this week
- **THEN** it is announced as "This week, 2 of 3", and the bar shows two of three parts filled

### Requirement: Check-in controls are visible by touch
On a device whose main pointer is coarse, the control of a habit's row that opens the other ways to check in, and the control of a check-in on the habit's page that edits its note, SHALL be visible without a hover or a focus. With a fine pointer they SHALL appear on hover and on focus, as before. What they do does not change.

#### Scenario: The menu of a habit's row on a phone
- **WHEN** the Habits screen is open on a touch phone
- **THEN** each row that offers other ways to check in shows the control that opens them

#### Scenario: A mouse
- **WHEN** the same screen is open with a mouse and no row is hovered or focused
- **THEN** the control is not drawn

### Requirement: Habits on a phone
While Habits is on, below 768 px the Habits screen SHALL be drawn for the phone: the phone header with **New habit** in its bar and the day's progress as its lead line; a strip of the seven days ending on the logical today, today chosen; then the habits grouped by part of the day, each as one row with a ring of at least 44 px in the habit's hue, the title on up to two lines, one line with the anchor and the measure, and the last seven days as small read-only marks. A tap on the ring SHALL act on the chosen day; a hold on the row SHALL open the row's actions as a sheet; a tap on the title SHALL open the habit page. Choosing an earlier day SHALL list only the habits with that day in their history, an overdue habit included on the day it stands on and on the scheduled days after it, draw each ring with that day's state, and let a tap set it: a missed, skipped or rest day, or such a day of an overdue habit, becomes done, a done or tiny day is cleared, and an amount habit opens Set amount for that day. Each action SHALL be one batch with one Undo, SHALL work offline, and SHALL converge as the same action does on the desktop screen. From 768 px the screen SHALL be the desktop screen.

#### Scenario: Check in with a thumb
- **WHEN** at 390 px the person taps the ring of Read
- **THEN** today's occurrence of Read is completed, the ring fills, and one Undo reverts it

#### Scenario: Fix yesterday
- **WHEN** the person chooses yesterday in the day strip, where Stretch was missed, and taps Stretch's ring
- **THEN** yesterday's Stretch is done, the series does not move, and the day strip's ring for yesterday shows one more kept

#### Scenario: A hold
- **WHEN** the person holds Read's row
- **THEN** a sheet offers Check in, the tiny version, Skip this day, Open and Edit

#### Scenario: Off
- **WHEN** the window is 768 px wide
- **THEN** the Habits screen is the desktop screen

#### Scenario: An overdue habit on an earlier day
- **WHEN** Stretch, `every day`, has stood on Monday since it was last checked in, and on Wednesday the person chooses Tuesday in the day strip and taps Stretch's ring, then chooses Monday and taps it
- **THEN** Stretch is listed on both days; Tuesday becomes done without moving Stretch, and Monday becomes done and Stretch due today

### Requirement: Today's progress on the Habits screen
While Habits is on, the Habits screen's header SHALL read how many of the habits due on the chosen day are kept, "3 of 5 today" for today, counting each non-graduated habit whose day is due, done, the tiny version, partial or missed (a skipped day is a rest, and a target habit counts only until its period is met or when kept that day), and as kept the done and tiny days. With no habit due the line SHALL not be shown. It SHALL be derived from the device's rows, offline too.

#### Scenario: Halfway through the day
- **WHEN** Run, Stretch and Read are due today and Run is checked in
- **THEN** the header reads "1 of 3 today"

#### Scenario: Nothing due
- **WHEN** the only habit is Run on `every mon, wed, fri` and today is Tuesday
- **THEN** no progress line is shown

### Requirement: Taking back today's check-in
While Habits is on, the check control of a habit kept today (its row's button, the phone ring, the habit page's Done today and the ring in Today's strip) SHALL take back today's check-in with one Undo: today's record is removed and, when the habit had moved past today and no later day has been recorded since, the habit is due today again with its time, start and deadline moved alike. An amount habit's control SHALL keep adding its step. The control SHALL be a toggle that reads as pressed while the habit is kept today and keeps its name; Space on a kept row SHALL take back as the button does. The writes SHALL be ordinary field operations that work offline and converge as any edit.

#### Scenario: A mistaken tap
- **WHEN** the person checks in Read, the toast has gone, and they press Read's check button again
- **THEN** today's record of Read is gone, Read is due today again and the thread shows today as today

#### Scenario: An amount
- **WHEN** Water has reached 8 of 8 glasses and the person presses its button
- **THEN** a glass is added, as before

### Requirement: Skip this day
While Habits is on, a habit's row menu, the phone row's sheet and the habit page's log row (as **Skip**) SHALL offer **Skip this day** when its current occurrence is due today or earlier and is not kept, unless the habit has a target or an amount. It SHALL skip the current occurrence exactly as Skip does in a repeating task's menu, keeping the streak, with one Undo, offline too.

#### Scenario: A rest day
- **WHEN** the person chooses Skip this day on Run on a Wednesday
- **THEN** Wednesday reads skipped, Run's streak holds, and Run is due on Friday

#### Scenario: Not for a target
- **WHEN** the person opens Gym's menu, "3 times a week"
- **THEN** Skip this day is not offered

### Requirement: A reminder in the habit form
The habit form SHALL have **Remind me at**, an optional time. Saving a time SHALL set the habit's due time and one reminder at that time on every scheduled day, in the form's one batch with one Undo, with an id derived from the habit so two devices setting it offline end with one reminder. The field SHALL show the habit's due time when the habit has a reminder at that time. Clearing it SHALL remove that reminder and the due time. It SHALL work offline, on an end-to-end encrypted account too.

#### Scenario: Remind at half past seven
- **WHEN** the person sets Remind me at 07:30 on Stretch and saves
- **THEN** Stretch is due at 07:30 and reminds at 07:30 each day, and Undo removes both

#### Scenario: Two devices
- **WHEN** two offline devices each set Remind me at on Stretch and then sync
- **THEN** Stretch has one reminder

#### Scenario: Clear it
- **WHEN** the person clears Remind me at on Stretch and saves
- **THEN** Stretch has no reminder and no due time

### Requirement: A habit's year
While Habits is on, a habit's page SHALL show, under the month history, its last 53 weeks as a heatmap in the habit's colour, as Statistics shows a year of done tasks: weeks as columns from the first day of the week, newest last, the month names where a month starts, a sideways scroll on a narrow screen that opens on the current week, and the keyboard and names of that heatmap. Each day SHALL be drawn by its state, differing by shape as well as colour, and named with its date and state. The heatmap's accessible name SHALL summarise it ("140 of 160 scheduled days kept in the last 53 weeks"). The month history SHALL draw kept days in the habit's colour, and below 640 px SHALL fill the page's width with cells of at least 40 px. Both SHALL render from the device's rows, offline too.

#### Scenario: Months of reading
- **WHEN** the person opens Read, kept since June, on a 1280 px window
- **THEN** the page shows 53 weeks with June to November filled in Read's colour

#### Scenario: On a phone
- **WHEN** the same page is open at 360 px
- **THEN** the month grid fills the width and the heatmap shows the current week, the earlier weeks a sideways scroll away

#### Scenario: A day by keyboard
- **WHEN** a keyboard user moves into the heatmap and presses the left arrow
- **THEN** the day before today is focused and named with its date and state

### Requirement: The week board
While Habits is on, the Habits screen from 640 px up SHALL use the width of the window and show its open habits as a week board: a column per day of the seven days ending on the logical today, headed with the weekday and the date and today marked, and per habit one row with its colour, title, anchor and measure, a mark per day, its current streak and its menu, in the groups of the part of the day. A day's mark SHALL draw the day's state, differing by shape as well as colour, and SHALL be named with its date and state. Today's mark SHALL check in, take back or add a step exactly as the check button does. An earlier scheduled day's mark SHALL set the day to done, or clear a done or tiny day, without moving the habit, except on the day an overdue habit stands on, which moves it as "Month history" says; an amount habit's mark SHALL open Set amount for that day. An overdue habit's days from the one it stands on up to yesterday SHALL be such earlier scheduled days, and its today's mark SHALL check in as the check button does. A day the habit does not repeat SHALL not be a control. Every change SHALL be one batch with one Undo, SHALL work offline and SHALL converge as the same change does elsewhere. Below 640 px the screen SHALL keep its rows.

#### Scenario: Tick yesterday from the board
- **WHEN** the person opens Habits at 1280 px and clicks yesterday's mark of Stretch, which was missed
- **THEN** yesterday's Stretch is done, its mark fills, Stretch is not moved, and one Undo reverts it

#### Scenario: Today on the board
- **WHEN** the person clicks today's mark of Read
- **THEN** Read is checked in for today and the mark is pressed; a second click takes the check-in back

#### Scenario: A day off
- **WHEN** Run repeats `every mon, wed, fri` and the board shows a Tuesday
- **THEN** Run's Tuesday is a small dot that cannot be pressed

#### Scenario: Narrow
- **WHEN** the window is 600 px wide with the phone screens off
- **THEN** the screen shows the habit rows, not the board

#### Scenario: An overdue habit on the board
- **WHEN** Stretch, `every day`, has stood on Monday since it was last checked in, and the person opens Habits on Wednesday at 1280 px
- **THEN** Monday's, Tuesday's and today's marks are controls; clicking Tuesday's makes it done without moving Stretch, clicking Monday's makes it done and Stretch due today, and clicking today's checks Stretch in

### Requirement: The week at a glance
While Habits is on and at least one habit is open, the Habits screen SHALL show above its habits a row of three tiles: **Today**, a ring and how many of today's due habits are kept; **Last 7 days**, the share of the due days of the last seven that were kept; and **Streak**, the longest current streak among the open habits, with that habit's title. A tile with nothing to count SHALL show a dash. The tiles SHALL be derived from the device's rows, offline too.

#### Scenario: A good week
- **WHEN** of 20 due days in the last seven 16 were kept, 2 of today's 4 habits are checked in, and Read runs 22 days
- **THEN** the tiles read "2 of 4", "80 %" and "22 days" with "Read"

### Requirement: A habit's page as a dashboard
While Habits is on, a habit's page SHALL show its numbers as tiles: the current streak, the best streak, the strength with a bar in the habit's colour, the last 30 days as kept days of the due ones, and the **Total** kept days over the habit's lineage (done, tiny and partial days; skipped and open records never count), read as "{n} day" or "{n} days". It SHALL show the month, a **By weekday** chart and the year, side by side from 1024 px. The weekday chart SHALL show, per weekday from the first day of the week, the share of that weekday's due days kept in the last 12 weeks, and SHALL be readable as a list with one entry per weekday ("Monday, 9 of 12"). Everything SHALL be derived from the device's rows, offline too, and the page SHALL keep every control it had.

#### Scenario: The weak day
- **WHEN** the person opens Run, kept on most Mondays and Wednesdays and missed on most Fridays
- **THEN** the By weekday chart's Friday bar is the shortest and reads, for example, "Friday, 3 of 12"

#### Scenario: The numbers
- **WHEN** Read was kept 26 of its last 30 days and runs 22 days
- **THEN** the tiles read 22 days, the best streak, the strength and "26 of 30"

#### Scenario: The total kept days
- **WHEN** Run has 94 done days, 3 tiny days, 2 partial amount days and 2 skipped days in its lineage
- **THEN** the Total tile reads "99 days"

### Requirement: More reminder times a day
Under **Remind me at**, the habit form SHALL offer **Another time**, up to five more times the same day. Saving SHALL make the earliest time Remind me at's, as "A reminder in the habit form" says, and each other one a reminder at its minutes after the due time, on every scheduled day, in the form's one batch with one Undo, with ids derived from the habit and the time's place so two devices end with the same reminders. The form SHALL show them again in order; a time removed SHALL remove its reminder; clearing Remind me at SHALL remove them all. A reminder's **Done** on a habit SHALL be the habit's check-in: one step of a daily amount, or the day done; on an amount habit the later reminders of the day SHALL still fire while the amount is not reached. It SHALL work offline.

#### Scenario: Push-ups three times a day
- **WHEN** Push-ups has a daily amount of 30 with each check adding 10, Remind me at 10:00 and Another time 15:00 and 20:00, and the person chooses Done on the 10:00 reminder
- **THEN** today's amount is 10 of 30, and the 15:00 and 20:00 reminders still fire today

#### Scenario: Remove a time
- **WHEN** the person removes 15:00 from Push-ups and saves
- **THEN** Push-ups reminds at 10:00 and 20:00 only

### Requirement: An amount mark sweeps to its share
Wherever an amount habit's day mark is shown filled by its share of the day's amount, a change of that share SHALL sweep the filled part from the old share to the new one over the moment duration, forward when a step is added and back when one is taken away. Under the system's reduced-motion setting, or with the app's motion set to none, the share SHALL change at once. The sweep SHALL change nothing but how the mark is drawn.

#### Scenario: A step sweeps the fill
- **WHEN** the user adds a glass to "Water, 8 glasses" holding 3
- **THEN** the mark's fill sweeps from three eighths to four eighths

#### Scenario: Reduced motion
- **WHEN** reduced motion is on and the user adds a step
- **THEN** the mark shows the new share at once

### Requirement: Checking in an overdue habit
When a habit without a target is overdue and the logical today is one of its scheduled days, its check-in, or for an amount habit the step that reaches today's amount, (the row's button, the Today strip, the habit's page and a reminder's Done) SHALL record today as done or tiny, leave the scheduled days it skipped over without a record so they read as missed, and move the habit to its next scheduled day after today, also when it was behind by one day only, with one Undo that takes back both. On a day the habit is not scheduled, the check-in SHALL complete its late occurrence as before. Past days SHALL stay editable from the thread and the month grid. The writes SHALL be ordinary field operations that work offline and converge as any edit.

#### Scenario: Overdue daily habit
- **WHEN** Read, every day, is due Monday 5 October and the user checks it in on Wednesday 14 October
- **THEN** 14 October reads done, 5 to 13 October read missed, Read is due 15 October, and one Undo makes it due 5 October again with no record for the 14th

#### Scenario: Not a scheduled day
- **WHEN** Gym, every Monday, is due Monday 12 October and the user checks it in on Wednesday 14 October
- **THEN** 12 October reads done and Gym is due 19 October

#### Scenario: One day behind
- **WHEN** Read, every day, is due Tuesday 13 October and the user checks it in on Wednesday 14 October
- **THEN** 14 October reads done, 13 October reads missed, and Read is due 15 October

#### Scenario: An amount left short
- **WHEN** Water, 5 glasses every day, has 4 glasses on 13 November and the user adds 5 glasses on 14 November
- **THEN** 14 November reads done, 13 November stays partial with no record, and Water is due 15 November

### Requirement: A habit is never late
A habit SHALL never read as late or overdue, wherever late tasks are named: the Today briefing, the widgets' Today list and its overdue count, and the agent tools (`overdue` on a task, `today_summary`). A scheduled day without a check-in is missed, as the Habits screen, the strip and the month grid show it, and a target habit's series date names the occurrence a check-in completes, not a missed day. `today_summary` SHALL list a habit whose series date is before today under `due_today`; a habit measured over periods (a target per week or month) SHALL be listed there while its current period's target is open, and left out once the target is met. The rule SHALL be read from the device's or server's local rows, work offline and give the same answer after sync.

#### Scenario: Target met
- **WHEN** Gym, 2 times a week, stands on Friday 11 December and was checked in on Monday 7 and Sunday 13 December
- **THEN** on 13 December the briefing names nothing late, and `today_summary` lists Gym neither as overdue nor as due today

#### Scenario: Target still open
- **WHEN** Gym, 2 times a week, stands on Tuesday 13 October and holds one check-in that week
- **THEN** on Thursday 15 October `today_summary` lists Gym under `due_today`, not `overdue`, and the widget shows it without an earlier date

#### Scenario: Missed yesterday
- **WHEN** Drink water, 8 glasses every day, reached 6 glasses on 14 October and is still due that day, and Call the bank was due 14 October too
- **THEN** on 15 October the briefing says Call the bank is a day late and does not count Drink water, the widget shows Drink water without an earlier date, and `today_summary` lists Drink water under `due_today` and Call the bank under `overdue`

### Requirement: Ask how much at a check-in
An amount habit SHALL have the additive field `habit_ask` (a boolean, false by default), converging by last-writer-wins and set offline in the habit form ("Ask how much at each check-in", shown with the daily target) or by the agent tools. While it is true, the check button of the Habits screen, the habit's page, Today's habits strip and the phone's Habits screen SHALL open a field for the day's amount, prefilled with `habit_step` and selected, instead of adding the step; saving SHALL add the typed positive amount to the day as Add N does (the device's own tally, so two devices offline add up), with an Undo, and Cancel or Esc SHALL add nothing. The button SHALL be named "Add an amount to <habit>". The menu's Add, Subtract and Set amount, and every place where no field can open (widgets, notification actions, the server's routes and tools), SHALL keep adding the step.

#### Scenario: A different amount each day
- **WHEN** Meditate has a daily target of 5 minutes, a step of 5 and asks how much, and the user presses its check button, types 20 and saves
- **THEN** today reads "20 of 5 minutes", is done, and one Undo takes the 20 minutes back

#### Scenario: Two devices offline
- **WHEN** the phone adds 10 minutes and the laptop 5 minutes to Meditate while both are offline, and both sync
- **THEN** both read 15 minutes for the day

### Requirement: Today habit card context menu

A habit card in Today SHALL open the same actions menu as its Habits board row on right-click anywhere on the card or when the focused card control invokes the keyboard context menu. A pointer-opened menu SHALL be placed at the pointer. Actions SHALL use the same availability rules, Undo, offline writes and convergence as the Habits board. Opening the menu SHALL neither check in nor navigate away. The menu SHALL load on demand. The check-in ring SHALL accept the menu’s Space and Shift+Space shortcuts where offered.

#### Scenario: Right-click a due habit
- **WHEN** a person right-clicks a due habit card in Today
- **THEN** the menu offers Check in, Log the tiny version, Skip this day, Open and Edit, where each action is available on the Habits board

#### Scenario: Target and amount habits
- **WHEN** a person opens a target or amount habit card's menu
- **THEN** its actions match the board, including no Skip for a target and the amount controls for an amount habit

#### Scenario: Keyboard context menu
- **WHEN** a person invokes the context menu from a focused card control
- **THEN** the menu opens and can be operated and dismissed with the keyboard

### Requirement: Kept habits at the end of Today
While Habits is on and Today shows habits, once every habit Today shows is kept today, Today SHALL show them at the end of the list instead of above the first task group: after the Done today group when it is shown, and before Close the day. This holds for the cards of a wide list, the phone's Habits row and the native Today's Habits card alike; they keep everything else they do. While any habit Today shows is still to do, Today SHALL show them above the first task group as before. Presentation only: it follows the device's own rows and check-ins, offline too, and converges as they do.

#### Scenario: Every habit kept
- **WHEN** Read is today's only habit and the person checks it in
- **THEN** Habits shows "1 of 1" at the end of Today, under Done today and above Close the day, and nothing about habits is left at the top

#### Scenario: One still to do
- **WHEN** Read is kept and Stretch is still due today
- **THEN** Habits stays above the first task group

#### Scenario: A check-in taken back
- **WHEN** every habit is kept and the person takes back Read's check-in
- **THEN** Habits returns above the first task group

### Requirement: Completing an overdue habit as a task
While a habit without a target or an amount is overdue and the logical today is one of its scheduled days, completing it from a list row, the task panel or page, a list shortcut or Close the day SHALL be its check-in as "Checking in an overdue habit" says: today gets the record, the days it skipped over stay without one, and the habit moves to its next scheduled day after today, with one Undo. A running time entry on it SHALL stop in the same batch. Completion through the REST API, CalDAV or an assistant tool is unchanged. The writes SHALL be ordinary field operations that work offline and converge as any edit.

#### Scenario: Ticked in a project list
- **WHEN** Stretch, every day, is due 22 December and the person ticks its row on 24 December
- **THEN** 24 December reads done, 22 and 23 December read missed, Stretch is due 25 December, and one Undo makes it due 22 December again with no record for the 24th

### Requirement: Picking a past day's state again clears it
In a past day's menu in the thread and the month grid, choosing the state the day already holds (Done, Tiny version or Skipped) SHALL clear the day as Clear does, as the week board's mark does for a kept day, with one Undo; it SHALL NOT write the same state again.

#### Scenario: Untick a past day
- **WHEN** the person opens 20 December, which reads done, and chooses Done
- **THEN** the day is cleared and reads missed, and the toast offers Undo

### Requirement: Avoidance habit mode
A habit series SHALL support an optional `habit_mode` field (`""` for a standard build habit, `"avoid"` for an avoidance habit). Any unknown value SHALL be read as a build habit. An occurrence record SHALL support an optional boolean `slipped` field (default `false`). Both fields SHALL be additive, non-content op-log fields so end-to-end encrypted accounts and offline devices compute identical habit statistics.

#### Scenario: Creating an avoidance habit offline and syncing
- **WHEN** a user creates a habit with `habit_mode: "avoid"` and a calendar recurrence while offline
- **THEN** the client writes the task through `mutate()` with `habit: true`, `habit_mode: "avoid"`, and `due.date` set to the first scheduled date
- **AND** after syncing, every device and the server compute the same avoidance habit statistics without requiring any daily check-in ops

#### Scenario: Concurrent slips on two devices converge
- **WHEN** two offline devices both log a slip on the same scheduled date of an avoidance habit
- **THEN** both devices write to the same deterministic occurrence record id (`occurrenceId(pieceId, date)`) with `slipped: true`
- **AND** syncing converges to a single slipped day record without duplicates or conflict

### Requirement: Avoidance day states and streak calculation
For a habit with `habit_mode: "avoid"`, an unlogged scheduled day from the habit's first day up to `today` SHALL read as clean (`done`). A day with a record marked `slipped: true` SHALL read as `slipped`, reset the current streak to `0`, and count as `0` in strength. A day with a record marked `skipped: true` SHALL read as `skipped` and neither increment nor break the streak. The current streak SHALL count consecutive completed clean scheduled days strictly before `today` (`firstDay <= d < today`), and SHALL reset to `0` immediately if `today` is marked `slipped`. An avoidance habit SHALL never report `pending: true` or `overdue: true`.

#### Scenario: Brand-new avoidance habit starts at 0 and ticks up after a clean day
- **WHEN** a daily avoidance habit starts on `2026-12-10` with no occurrence records
- **THEN** on `2026-12-10` its `current` streak is `0`, `pending` is `false`, `overdue` is `false`, and `2026-12-10` has state `done`
- **AND** on `2026-12-11` with no records its `current` streak is `1` and `kept` is `1` of `1`

#### Scenario: Logging a slip resets the streak and clearing restores it
- **WHEN** a daily avoidance habit started on `2026-12-07` has no records on `2026-12-07` through `2026-12-10` and a `slipped` record is logged on `2026-12-10`
- **THEN** on `2026-12-10` its `current` streak is `0`, `best` is `3`, and `2026-12-10` has state `slipped`
- **AND** when `2026-12-10` is cleared (record tombstoned), its `current` streak returns to `3`

#### Scenario: Logging a slip does not move the series anchor date
- **WHEN** a user logs a slip on `today` or any past scheduled day of an avoidance habit
- **THEN** the occurrence record is written with `slipped: true` and `completed_at` set
- **AND** the series' `due` date is unchanged so `firstDay` remains stable

### Requirement: Avoidance habits in REST API, CLI, and MCP
Authenticated calls to `GET /api/v1/habits` and `GET /api/v1/habits/{id}` (and `list_habits` / `get_habit` MCP tools) SHALL include `"mode": "avoid"` on avoidance habits and omit `"mode"` on build habits. `POST /api/v1/habits/{id}/log` (and `log_habit`) SHALL accept `"state": "slipped"` on avoidance habits and `"state": "clear"` to undo a slip.

#### Scenario: Authenticated slip log via REST
- **WHEN** an authenticated client sends `POST /api/v1/habits/{id}/log` with `{"state": "slipped"}` for an avoidance habit
- **THEN** the server applies the occurrence record write through `ApplyStrict` and returns HTTP 200 with the updated habit view showing `streak: 0`

#### Scenario: Unauthenticated or invalid state is rejected
- **WHEN** an unauthenticated client calls `POST /api/v1/habits/{id}/log`
- **THEN** the server returns HTTP 401
- **AND** when an authenticated client sends `{"state": "slipped"}` for a build habit (or `{"state": "tiny"}` for an avoidance habit), the server returns HTTP 400 with `invalid_input`

### Requirement: Avoidance habits in native widgets
Native widget publications (`publishToday` via `widgetTasks`) SHALL exclude every task with `habit_mode: "avoid"` from the Today, Upcoming, Calendar, Project, and Inbox widget lists and their counts. Build habits SHALL remain in widgets exactly as before. The exclusion SHALL apply before overdue/count computation, so an avoidance habit never contributes to a widget's overdue count.

#### Scenario: An overdue-anchored avoidance habit does not appear in the Today widget
- **WHEN** an avoidance habit's series is due `2026-12-14` and today is `2026-12-17`
- **THEN** the published Today widget contains no row for that habit, its `count` does not include it, and its `overdue` count does not include it

#### Scenario: A build habit still appears in the Today widget
- **WHEN** a build habit is due today
- **THEN** the published Today widget lists it with its title, time, and priority as before

### Requirement: A met target rests everywhere
While Habits is on, a target habit whose current period is met and that holds no check-in today SHALL be left out of Today's habits (the strip, the phone's Habits row and the native Today's Habits card), the widgets' Today list (iPhone, Android and the Apple Watch, which read it) with the Upcoming widget's Today lead, and display mode's Today, until the next period begins. Every one of them SHALL begin a week on the person's first day of the week. Display mode SHALL list a habit whose series date has passed under Today, without a date and never as late. The rule SHALL be read from the device's local rows, work offline and give the same answer on every device after sync.

#### Scenario: A week that starts on Sunday
- **WHEN** the week starts on Sunday and "Watch a movie", once a week, was checked in on Wednesday
- **THEN** on Saturday it is in neither Today's habits, the widgets nor display mode, and on Sunday it is back in all of them

#### Scenario: Display mode dates
- **WHEN** a daily habit's series date is two days ago and display mode shows Today
- **THEN** the habit is under Today, without a date and not in the late colour

### Requirement: Habit-linked goal trackers in Habits overview
While both Habits and Goals are on and at least one open goal links to a habit, the Habits screen SHALL display a compact tracker strip for those habit-linked goals (title, progress and on-pace indicator, opening the goal's page), computed locally and offline. When no open goal links to a habit, or when Goals is off, no tracker strip SHALL appear on the Habits screen.

#### Scenario: Habit-linked goals shown in Habits overview
- **WHEN** Habits and Goals are both on and an open goal links to a habit
- **THEN** the Habits screen shows a compact tracker for that goal that navigates to the goal's page

#### Scenario: No habit-linked goals or Goals off
- **WHEN** Goals is off, or no open goal links to any habit
- **THEN** the Habits screen shows no goal tracker strip

### Requirement: A habit's day dragged in the calendar
While Habits is on, a habit's current occurrence dropped on another day or time in Day, Week or Month SHALL move that occurrence alone, as a later occurrence dropped there does: it gets its own record at the new date and time, and the habit keeps its schedule from its next scheduled day. A habit with a completion-relative rule SHALL move as before. The writes SHALL be ordinary field operations in one batch with one Undo, work offline and converge as any edit.

#### Scenario: Today's occurrence moved to the morning
- **WHEN** Read, every day at 20:00, is due today and the user drags it to 07:00 today in Week
- **THEN** today's Read is at 07:00, Read is due tomorrow at 20:00 and every later day keeps 20:00

### Requirement: Own order within a part of the day
While Habits is on, a person SHALL be able to put their open habits in their own order within each part of the day (Morning, Afternoon, This Evening, Any time). The order SHALL be personal, stored with the person's settings as the ordered list of the habits placed by hand, and moving a habit SHALL never change its project, its position in the project, its part of the day or its time. Within a part of the day the habits placed by hand SHALL come first, in the stored order, then the others by Remind me time, then title, as before any move; a new habit SHALL come after the placed ones. The Habits screen (the week board, the rows and the phone screen), the Habits sidebar and Today's habit pills SHALL follow this order. A habit SHALL move one place with Move up and Move down in its menu and in the phone's hold sheet, with Alt+Up and Alt+Down on its focused row, and by dragging its row with a mouse within its part of the day; it SHALL not move into another part of the day this way, and Move up SHALL not be offered on the first habit of a part nor Move down on the last. Each move SHALL show "Order changed" with Undo, which restores the previous order. The order SHALL be one value written as one operation, applied locally first so it works offline, reaching the person's other devices after sync; concurrent moves on two devices SHALL converge to the newer whole order, with no habit listed twice or lost. The stored list SHALL hold at most 500 habit ids; ids of habits that are deleted or unknown SHALL be dropped at the next move.

#### Scenario: Read before Run
- **WHEN** Morning lists "Run" (Remind me 07:00) then "Read" (08:00) and the person chooses Move up in Read's menu
- **THEN** Morning lists Read then Run, on the Habits screen, the sidebar and Today's pills, also after a reload and on the person's other devices after sync, and both habits keep their times

#### Scenario: Keyboard
- **WHEN** the person focuses Run's row on the Habits screen and presses Alt+Down
- **THEN** Run moves one place down within its part of the day and keeps the focus

#### Scenario: Not across parts
- **WHEN** Read is the last habit of Morning
- **THEN** its menu offers no Move down, Alt+Down does nothing, and a drag onto an Afternoon row does not move it

#### Scenario: A new habit
- **WHEN** the person has put Read above Run and then creates "Stretch" in Morning at 06:00
- **THEN** Morning lists Read, Run, then Stretch

#### Scenario: Undo
- **WHEN** the person moves Read up and chooses Undo on "Order changed"
- **THEN** Morning lists Run then Read again

#### Scenario: Offline
- **WHEN** the device is offline and the person moves a habit
- **THEN** the new order shows at once and reaches the other devices on the next sync

### Requirement: A habit counted from its last check-in
A build habit whose rule is counted from completion (`every N days after completion`, or weeks or months) SHALL be measured from its records, not from the calendar. Each done, tiny, partial or skipped record SHALL count the rule's days from its date; that date SHALL be a day the habit was due, missed when the next record came later and pending when it is the current occurrence. Every other day from the habit's first record (or today, if earlier) up to today SHALL be a rest day, never missed, and SHALL be settable like a past day. Today SHALL be pending once the current occurrence is today or earlier, and a rest day before that; either way a check-in SHALL be possible. A check-in, a skip, or completing the task from anywhere (lists, the panel, keys, the REST API, MCP tools, routines) SHALL write the record of today, not of the due date, and move the series to the rule's days after today; a second check-in on a kept day SHALL change nothing. Setting, clearing or logging any day up to today SHALL write or clear that day's record and move the series to the rule's days after the latest done, tiny or skipped day, or to today when none is left; taking back today's check-in SHALL be clearing today. The overdue check-in of calendar habits SHALL NOT apply. Streaks, kept and strength SHALL count the days it was due as its scheduled days, with the strength's frequency of the interval, on devices and server alike (shared vectors). An avoidance habit SHALL NOT take such a rule. Habits with a calendar rule SHALL behave as before. Everything SHALL work offline and converge as ordinary field operations.

#### Scenario: Early
- **WHEN** "Stretch" (`every 2 days after completion`) was kept on Monday and the person checks it in on Tuesday
- **THEN** Tuesday is done, Wednesday holds no record, and Stretch is due on Thursday

#### Scenario: Late
- **WHEN** Stretch was kept on 8 October, was due on the 10th, and the person checks it in on the 14th
- **THEN** the 14th is done, the 10th reads missed, the 9th and the 11th to the 13th rest, and Stretch is due on the 16th

#### Scenario: A forgotten day
- **WHEN** Stretch was kept on the 1st, is due on the 3rd, and on the 4th the person sets the 3rd to Done in the thread
- **THEN** the 3rd is done and Stretch is due on the 5th, not overdue

#### Scenario: Through the API
- **WHEN** an assistant completes Stretch, due on the 10th, with complete_tasks on the 14th
- **THEN** the record is the 14th's and Stretch is due on the 16th, the same as a check-in on a device

#### Scenario: Calendar habits unchanged
- **WHEN** a habit with `every 2 days` is checked in on a day its calendar did not plan
- **THEN** it behaves as before: the next planned occurrence is kept early

### Requirement: Not today for a habit with a target
A due habit with a target per week or month SHALL offer "Not today" in its menus. It SHALL move the habit to the next day its rule allows after today, without writing a check-in, a skip or a slip, and SHALL offer undo. A habit without a target SHALL NOT offer it.

#### Scenario: Put off to tomorrow
- **WHEN** the person chooses "Not today" on a habit due today with a target of 3 a week
- **THEN** the habit is due tomorrow, today has no record, and the week's count is unchanged

### Requirement: A habit's time on Today
A habit pill on Today SHALL show the habit's time, in the user's time format and zone, before its title when the habit has one.

#### Scenario: A morning run
- **WHEN** a daily habit Run is due today at 07:30
- **THEN** its pill on Today reads "07:30 Run"

### Requirement: A habit reminded several times a day moves on the calendar
A habit with a daily amount and later reminder times on the same day SHALL be drawn on the calendar grid at its due time until a step is logged that day, then at the next reminder time for each logged step (the amount logged over the habit's step), and at its last time beyond that, until the day's goal is met. Only the drawing SHALL move: the habit's due time, its reminders and every edit from the calendar SHALL keep reading the habit as stored.

#### Scenario: Logged once of three
- **WHEN** a habit of 30 push-ups in steps of 10, due 10:00 with reminders at 15:00 and 20:00, has 10 logged today
- **THEN** the calendar draws it at 15:00 today, and its due time stays 10:00
