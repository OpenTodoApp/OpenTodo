---
title: Recurring task rules
summary: The repeat rule grammar, how the next date is worked out, what completing, skipping, moving or editing one occurrence does, and changing a series from one date on.
audience: user
section: Reference
specs: [recurring-tasks, habits]
screens: []
order: 30
---
# Recurring task rules

A task can repeat. The rule is a short English phrase stored in the task's
`recurrence` field, for example `every weekday` or `every 3 days after completion`.
The same grammar is implemented by the server (`internal/recurrence`) and the
web app (`web/src/lib/recurrence.ts`), and both are tested against one shared file
of test vectors (`web/src/lib/recurrence.vectors.json`; the projected occurrences have
their own, `web/src/lib/occurrences.vectors.json`), so every device and the
REST API compute the same dates. Every example on this page is one of those vectors.

The app shows a rule in your interface language (`every 2nd tuesday` reads "Every month on
the second Tuesday", or "Jeden Monat am zweiten Dienstag" in German). The stored rule is
the English phrase described here. A task's Repeat field takes that phrase in every language,
and also the repeat phrases quick add reads in [its languages](quick-add.md): "elke maandag"
is stored as `every monday`.

## Grammar

```
every <pattern> [after completion] [until YYYY-MM-DD | for N times]
```

Rules are case-insensitive and extra whitespace is ignored. A rule is at most 200
characters. What gets stored is the canonical form: lowercase, single spaces,
weekday names spelled out, ordinals with the correct suffix. `Every  2nd  Tuesday`
is stored as `every 2nd tuesday`.

| Pattern | Examples | Meaning |
| --- | --- | --- |
| day, N days | `every day`, `every 3 days` | Daily, or every N days (1–999). |
| week, N weeks | `every week`, `every 2 weeks` | Every 7 × N days. |
| N weeks on weekday names | `every 2 weeks on saturday`, `every 3 weeks on mon, fri` | Those weekdays, every N weeks (see below). `every week on tuesday` is stored as `every tuesday`, and on a task due on its one weekday the rule is stored as the plain week interval, `every 2 weeks` ([older devices](#rules-older-devices-read)). |
| weekday | `every weekday` | Monday to Friday. |
| month, N months | `every month`, `every 6 months` | Same day of month; a day the month does not have becomes its last day. |
| year, N years | `every year`, `every 2 years` | Same date; 29 February becomes 28 February in common years. |
| weekday names | `every monday`, `every mon, wed, fri`, `every tuesday and thursday` | Any set of weekdays, full names or three-letter abbreviations, separated by commas or "and". |
| day of month | `every 1st`, `every 15th`, `every 31st`, `every 1st, 15th`, `every 10th and 25th` | That day of each month, or each of several days, separated by commas or "and" and stored in order (`every 1st, 15th`); in shorter months the last day, once when two of the days fall on it. A 1.0 device cannot read several days ([older devices](#rules-older-devices-read)). |
| last day | `every last day` | The last day of each month. |
| ordinal weekday of the month | `every first weekday`, `every 2nd weekday`, `every last weekday` | 1st/first to 4th/fourth or last Monday–Friday of each month. |
| ordinal weekday | `every 2nd tuesday`, `every first monday`, `every last friday` | 1st/first to 4th/fourth or last of that weekday in each month. |
| N months on an ordinal weekday or the last day | `every 6 months on the last weekday`, `every 3 months on the 2nd tuesday`, `every 6 months on the last day` | That day in every Nth month, counted from the month of the current due date (see below). "the" is optional; `every month on the last weekday` is stored as `every last weekday`, `every month on the last day` as `every last day`. A 1.0 device cannot read it ([older devices](#rules-older-devices-read)). |
| ordinal weekday of a month | `every last sunday of march`, `every 4th thursday of november`, `every 2nd monday in oct` | That weekday once a year, in that month ("of" or "in", full month names or three letters). Stored as `every last sunday of march`; a 1.0 device cannot read it ([older devices](#rules-older-devices-read)). |

`every 2nd` is the 2nd day of each month; `every 2nd tuesday` is the second Tuesday;
`every 2nd weekday` is the second Monday–Friday. Weekends are not counted: in
March 2026, which starts on a Sunday, `every first weekday` is Monday 2 March and
`every 2nd weekday` is Tuesday 3 March. `every first weekday` is stored as
`every 1st weekday`.

### Completion-relative rules

Add `after completion` to a day, week, month or year interval to count from the
day the task is actually completed instead of from its due date:
`every 3 days after completion`, `every week after completion`. Calendar patterns
(weekdays, days of month, ordinals) cannot be completion-relative.

### End conditions

- `until YYYY-MM-DD`: no occurrence after that date, e.g. `every day until 2026-12-31`.
- `for N times`: the series has N occurrences in total, e.g. `every weekday for 10 times`.
  Skipped occurrences do not count.

Only one end condition per rule.

## How the next occurrence is computed

All dates are floating calendar dates (`YYYY-MM-DD`), like `due` itself; the
computation never converts through a time zone, so daylight saving changes have
no effect. The due time, if any, is kept.

A [deadline](tasks-and-projects.md#deadlines) on the series moves by the same
number of days as the due date: `every monday` due 12 October with the deadline
14 October is next due 19 October with the deadline 21 October, also when an
overdue series catches up. Skipping and "this occurrence only" move it the same
way. The completed occurrence and a detached copy keep the deadline they had.
A [start date](tasks-and-projects.md#when-a-task-starts) moves the same way, so
a task deferred until two days before it is due is deferred again before the
next occurrence. **This Evening** stays on the series. Parking a repeating task
in Someday clears its due date and so ends the repetition.

- **Calendar rules**: the next occurrence is the first matching date strictly
  after the current due date. If that date is already in the past (the task was
  overdue), it is instead the first matching date after today: overdue tasks catch
  up rather than piling up, and no missed occurrences are generated. Interval rules
  keep their rhythm while catching up (`every 3 days` due on the 1st, completed on
  the 10th, moves to the 13th).
- **Completion-relative rules**: the next occurrence is counted from the local
  date of completion. `every 3 days after completion` due Monday and completed on
  Wednesday is next due Saturday; completed on the Sunday before, it is next due
  Wednesday. Completing it again on the same day gives the same due date each
  time: the date counted from the completion day stands even when an earlier
  completion that day already wrote a record for it.
- **Month ends**: `every month` due 31 January moves to 28 (or 29) February. The
  rule has no memory of the original day, so the following month is the 28th too;
  use `every 31st` or `every last day` to stay at the end of the month.
- **Every N weeks on weekdays**: the weeks run Monday to Sunday, and the rule
  repeats in every Nth week counted from the week of the current due date. The
  next occurrence is the first of its weekdays after the due date in such a week,
  also when catching up. A due date on another weekday is an occurrence of its
  own and the next ones follow the rule: `every 2 weeks on saturday` due
  Wednesday 4 November 2026 is next due Saturday 7 November, then 21 November.
  Due Sunday 8 November, it is next due 21 November, since that Sunday ends the
  week of 7 November. Completed late on Sunday 6 December after being due
  7 November, it moves to 19 December, keeping the rhythm. These are the dates of
  the iCalendar rule `FREQ=WEEKLY;INTERVAL=2;BYDAY=SA` starting on the due date,
  which is how [CalDAV](caldav.md) serves it. Your week-start setting does not
  change them.
- **Every N months on an ordinal weekday**: the rule repeats in every Nth month
  counted from the month of the current due date, also when catching up.
  `every 6 months on the last weekday` due 31 December 2026 is next due
  30 June 2027, then 31 December 2027. Due 13 December 2026, it is next due
  31 December 2026. These are the dates of `FREQ=MONTHLY;INTERVAL=6;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1`
  starting on the due date, which is how [CalDAV](caldav.md) serves it.
- A rule set on a task without a due date gives it one: the first matching date
  from today on (for `every 2 weeks on saturday`, the next Saturday, which then
  sets the rhythm).

### Rules older devices read

OpenTodo 1.0 does not know week intervals on weekdays. So whatever writes a
rule (quick add, the Repeat field, the API, an assistant, CalDAV, an import or
the vault) stores the form 1.0 reads when one gives the same dates: on a task
due on Saturday, `every 2 weeks on saturday` is stored as `every 2 weeks`, which
the due date keeps on Saturdays. On a task due on another day, with several
weekdays, or without a due date, the rule keeps its weekdays, the only way to
say it. A 1.0 device shows such a rule as text, and completing the task
there ends the series ([stability](stability.md#what-may-change-within-1x)):
update your devices. The same goes for several days of the month
(`every 1st, 15th`), which no 1.0 rule can say.

## Completing, skipping and editing

- **Complete**: a completed copy of the current occurrence (the *occurrence
  record*) goes to Completed, and the task moves to its next occurrence. When the
  end condition is reached the task completes like any other task.
- **Reopen subtasks when it repeats** (under the rule in the detail panel) turns the
  subtasks into a checklist that repeats: each time the task moves to its next occurrence, its
  completed subtasks reopen. A subtask with its own rule keeps it, a trashed one
  stays in the Trash, and one Undo takes back the completion and the reopening.
- **Skip** (`Shift+K`, or *Skip* in the detail panel): moves the task to the next
  occurrence without recording a completion. Completion-relative rules skip as if
  completed today. Skipping the last occurrence is not possible; complete or delete it.
  For a [habit](#habits), a skip also writes that day's occurrence record marked
  `skipped`, in the same batch as the move, so the history can tell a skipped day
  from a missed one. A skipped record is not a completion: it is not listed in
  Completed, does not match `completed` filters and does not count towards
  `for N times`. A task that is not a habit skips exactly as before, with no record.
- **This occurrence only** (`Shift+O`, or the button in the detail panel): writes the
  current occurrence's record, open and without a rule, and moves the series to its
  next occurrence. Edit or move the record freely: it stays the occurrence of that
  date.
- Every other edit (title, notes, project, priority, labels, due time, rule)
  applies to the series, because the series is the task. A change of the title,
  priority, labels, section, estimate, time and zone, assignee or location also
  goes to every open occurrence record that still holds the series' previous value,
  so renaming "Study" renames Wednesday's moved session but not one you renamed
  alone. Notes, dates and done or skipped records never change this way.
- **Reopen** an occurrence record and it becomes an open occurrence of its date
  again; the series is not moved back. Reopening a series that ended keeps its rule,
  so its next completion continues the schedule.
- **Tracked time** stays on the series, since the series is the task. Its total
  against the estimate counts the entries since the latest completion or skip
  among its records dated before its current occurrence; see
  [Tracked against estimated](time-tracking.md#tracked-against-estimated).
  The `tracked` filter term and `tracked_minutes` still count every entry.

In a shared project a repeating task can pass between people each time it is completed; see [Take turns](take-turns.md).

## One occurrence alone

Any occurrence from the current one on can be acted on alone, as calendars do with
"this event only": complete it early, skip it, move it to another day or time, or
edit its title, notes or anything else. Doing so writes the occurrence's *record*:
a task with the id derived from the series and the date, `series_id` set and
`occurrence_date` holding the date it stands for, even after it is moved (the
override date of [CalDAV](caldav.md#one-occurrence-alone)). The record can be open (moved or edited, still to do), done or
skipped.

- **From the calendar**: right-click a projected occurrence, long-press it, or focus
  it and press <kbd>Shift</kbd>+<kbd>F10</kbd> or the menu key: **Open**, **Complete
  this occurrence**, **Skip this occurrence** (**Skip this day** for a habit) and
  **Move to…**. Drag it with the mouse to another day in Month and Plan, or to another
  slot in Day and Week, to move this occurrence alone; a toast offers Undo. Dragging
  the series' own row still moves the series.
- **From the panel**: opening a projection opens the occurrence panel. Under the title
  a control reads **This occurrence · All occurrences**: opened from a projection it
  is on This occurrence, names the date ("Wednesday 14 October · one occurrence of a
  repeating task"), shows the series' values without editing them and offers
  **Complete**, **Skip**, **Move to…** and **Edit this occurrence**, which writes the
  record and opens it. Opened from the series row it is on All occurrences and the
  panel is the series' as before; switch to This occurrence to act on the current
  one. A record opens on This occurrence; All occurrences opens its series.
- **Deleting** an open record, or choosing to skip it, writes the skip: a record is
  never moved to the Trash by the app, because a purged record could never be
  written again. Undo right after a skip turns the record back into an open
  occurrence on its date.
- In lists a record is an ordinary task row on its own date with the repeat mark,
  whose tooltip reads "One occurrence of …".
- A viewer of a shared project sees projections and records but cannot act on them.
  A completion-relative series (`every 3 days after completion`) offers Open only:
  its later dates follow each completion.

### Exceptions

A date with a record is an *exception* of its series: no projection is drawn there,
and moving a calendar series on (completing, skipping, This occurrence only) goes to
the first occurrence date after the current one that is not an exception. A
completion-relative series instead always lands on the date counted from the day it
was completed, record or not. Completing Wednesday early in a `every mon, wed, fri` series due Monday makes Monday's
completion move the series to Friday. Nothing is stored on the series: the
exceptions are read from the records, so two devices that act on different dates
offline keep both.

A device can move the series before it sees another device's record and leave it
standing on an exception date. Any device that may edit the task then moves it to
the next free date after the next sync; every device computes the same date. The
server does the same before it completes a series.

### Moving a series onto a recorded date

For the same reason a series is never moved onto one of its exceptions.
Picking a date that is already done, skipped or moved, in When, by dragging the
series or with the Due action on a selection, leaves the series where it is: the
toast says why, or counts it as not moved when other tasks moved with it.
Changing the date in When moves the series' start and deadline by the same number
of days.

The server applies the same rule to the [API](api.md), [`ot edit --due`](cli.md)
and [assistants](mcp.md): such a change is refused with `409 series_date_taken`,
and the whole request fails, other tasks in it included (the app moves the
others); the message names the date and whether it is done, skipped or moved. Any other date, earlier ones included, still moves the series.
Devices syncing changes they made offline are never refused; the repair above
settles them.

### Counting with records

`for N times` counts done records; skipped ones never count, so a skip extends the
series by one. An open record uses up one of the remaining occurrences while it is
open: the current occurrence and the projections never exceed N minus the done and
open records, and completing an open record leaves that total unchanged. `until`
bounds every date, records included.

### Reminders of one occurrence

When an occurrence is moved, edited or detached, its record gets a copy of each
relative reminder of the series ("15 minutes before"), firing from the record's own
time; the copies' ids are derived from the record and the reminder, so two devices
make one copy. Absolute and deadline reminders stay on the series.

### Projected occurrences

The calendar draws the occurrences that would follow the current one inside the days
it shows: in the [Plan](calendar-views.md#plan-the-next-two-weeks) always, and in
[Day, Week and Month](repeating-on-the-calendar.md) while
**Show repeating occurrences** is on in the calendar's menu (on by default).
[Upcoming](repeating-on-the-calendar.md) lists them for the next 14 days
when you turn on the same item in its menu (off by default, so a daily task does not
fill it). They are faint, with a dashed edge and the repeat icon, and each day's
planned total counts their estimates ("45m repeating").

They are computed on each device from the rule, the due date and the series' records,
with one calculation shared by every view and the server (`web/src/lib/occurrences.ts`,
its Go port on the server, pinned by `web/src/lib/occurrences.vectors.json`), so every
device draws the same ones, offline too. They are never written: no operation, no row,
nothing to sync. A series draws at most 31 in the days on screen. None is drawn on or
before the current occurrence, nor before today, nor on an exception date, and an
end condition stops them.

They are not selected with <kbd>j</kbd> and <kbd>k</kbd>. Tab reaches them; clicking
one or pressing <kbd>Enter</kbd> opens the occurrence panel for its date, and its menu
and a drag act on that occurrence alone (see [One occurrence alone](#one-occurrence-alone)).
Moving or completing the series row moves the projections with it. Today, projects,
labels and saved views show the current occurrence only; a moved occurrence shows on
its new date as an ordinary row.

Scripts and assistants can read the same dates: `GET /api/v1/tasks/{id}/occurrences`
([API](api.md#a-series-dates-ahead)), `ot task occurrences`
([CLI](cli.md)), and the `next_occurrences` of a repeating task in the
[AI tools](mcp.md). Scripts act on one occurrence with
`POST /api/v1/tasks/{id}/occurrences/{date}/complete` and `/skip` and
`PATCH /api/v1/tasks/{id}/occurrences/{date}` ([API](api.md#one-occurrence-alone)),
or `ot task occurrence <task> <date> complete|skip|edit`.

## This and following

Routines change from a date on: the Spanish class moves from 18:00 to 19:00 after
the autumn break, the gym days change from Monday to Tuesday. Changing such a series
under All occurrences would also rewrite the occurrences before that date, so a
series can be changed from one of its later occurrences on instead, as calendars do
with "this and following events".

- **In the panel**: open a projected occurrence after the current one (or a record of
  one). The scope control reads **This occurrence · This and following · All
  occurrences**. Choose **This and following**: the series' values become editable,
  and the first change (the time, the title, the rule, the priority, anything in the
  panel's properties) *splits* the series. The series ends the day before that date
  (its rule gets `until`), and a new series starts on that date with the change. The
  panel then shows the new series, on All occurrences, and a toast reads "Changed
  from Wednesday 14 October on" with **Undo**, which takes back the whole split. The
  option is not offered on the current occurrence (an All-occurrences edit does the
  same there), for a completion-relative rule, or to a viewer of a shared project.
  Notes, subtasks and custom fields of the series are not edited from there.
- **Delete this and following**: in a projection's menu, ends the series the day
  before that occurrence (`until`), with Undo. No new series is made.

For the #537 example: "Study" repeats `every weekday` at 18:00 and is due Monday the
12th. Open Wednesday the 14th, choose This and following and set 19:00. "Study" stays
due the 12th at 18:00 with `every weekday until 2026-10-13`, so Tuesday the 13th still
shows its 18:00 projection, and a new "Study" repeats `every weekday` from the 14th at
19:00.

### What happens to occurrences after the date

Done, skipped and moved occurrences from that date on stay as they are: they keep
their own values and remain exceptions, so the new series draws no projection on
them (Thursday moved alone to 20:00 stays at 20:00). An open occurrence that still
holds the old value takes the change, as with an All-occurrences edit. The new
series starts on the first date its rule produces from the split date that is not
already done, skipped or moved, at the series' time unless the change sets another,
and gets copies of the series' relative reminders. It keeps the series' project,
labels, priority, habit flag and end condition.

### Pieces of one lineage

The series and the series that continue it are the *pieces* of one lineage. The new
series records which series it continues and from when (`split_from`, see
[sync.md](sync.md)); its id is derived from the series and the date, so two devices
that make the same split offline make one new series, whose fields then follow the
later change of each. Each piece produces occurrences from its own date to the day
before the next piece's date, whatever its own `until` says, so two devices that
split at different dates offline end with three pieces and no date shown twice:
splits at the 14th and the 20th leave the series running to the 13th, the first
new series from the 14th to the 19th and the second from the 20th. Any device that
may edit a piece whose stored `until` is later than that derived end writes the
derived `until`, so the rule text matches on every device, in CalDAV and in the
vault. The later piece then lacks the earlier piece's change; edit it under All
occurrences to combine them.

- **Counting**: `for N times` counts the done and open occurrences of the whole
  lineage, the earlier pieces' remaining occurrences first. A series `every weekday for 20 times`
  split after its 8th session still totals 20, and the last one falls
  on the date the series would have ended on.
- **Habits**: a habit's streak and month history read the whole lineage as one
  series: each piece's rule schedules its own dates, and a record of any piece
  counts. Splitting gym days from Monday, Wednesday and Friday to Tuesday and Thursday
  in the middle of a month keeps the streak, and the month grid shows the old days
  before the date and the new ones after it.
- **In the panel**: the new series reads "Continues Study from Oct 14" with a link to
  the series it continues, and that series reads "Continues as Study from Oct 14".
- All occurrences on a piece edits that piece from its current occurrence on; choose
  **Also past ones** to change the earlier pieces too ([below](#all-occurrences-only-future-ones-or-also-past-ones)).
- A lineage is followed for at most 50 pieces; older ones end at their own `until`.

Scripts split a series with `POST /api/v1/tasks/{id}/split`
([API](api.md#this-and-following)) or `ot task split <task> --from <date>`
([CLI](cli.md)); the occurrence list of a series continues into the pieces after it,
naming each date's series. CalDAV serves each piece as its own repeating task
([CalDAV](caldav.md#this-and-following)), and the [vault](vault.md) writes each as its
own line. A calendar app's own "this and future" edit arrives as a rule change on the
old task and a new task, which are not linked as one lineage.

## All occurrences: only future ones or also past ones

All occurrences edits the series from its current occurrence on: done and skipped
occurrences keep their values, and so do the earlier pieces of a series changed from
a date on. That is right for a new time, not for a typo. So when the panel shows a
series on All occurrences and it has a past (a done or skipped occurrence, or an
earlier piece), a second choice appears under the scope control: **Only future ones**
(selected each time the panel opens the series) · **Also past ones**. A series with
no past shows no second choice, and a viewer of a shared project never sees it.

With **Also past ones** chosen, a change also reaches the past, in the same batch
with one **Undo** (the toast reads "Changed past occurrences too"):

- **Done and skipped occurrences** of the series and every occurrence of its earlier
  pieces take the new title, notes, labels, project and priority, where they still
  hold their series' value: an occurrence renamed on its own ("Study: mock exam")
  keeps its name. Their completion, their skip and their date never change, and a
  new time or rule never reaches them.
- **Earlier pieces** take the same fields, a new time on their own dates, and a new
  rule that keeps each piece's end (`until`), so no past date is rewritten.
  Completion-relative rules, a cleared rule and a cleared date are not carried.
- **Later pieces** (on an earlier piece) are never changed: they start where someone
  changed the series on purpose.

Renaming "Spansh class" to "Spanish class" with Also past ones fixes every completed
session too. A note saved under Also past ones reaches the past occurrences that
held the series' previous note. The choice goes back to Only future ones when the
panel leaves the series. Everything is planned from the device's own rows, so it
works offline; the writes are ordinary field edits and converge like any other. On
an encrypted account the device encrypts each occurrence's title and notes itself.

`PATCH /api/v1/tasks/{id}` on a series changes that task only, as before: it never
changed occurrences, so it has no scope to choose. A script changes a past
occurrence through its own id (`PATCH /api/v1/tasks/{record id}`).

## Sync and convergence

The rule is stored in `task.recurrence` and occurrence records point back with
`task.series_id`, with `task.occurrence_date` naming the date they stand for (see
[sync.md](sync.md)); a record written before that field stands for its due date. An occurrence record's id is derived
from the series id and the occurrence date (SHA-256, formatted as a UUID), and
the next due date is a pure function of the rule and dates every device shares.
Two devices that complete the same occurrence offline therefore write the same
record and the same next due date, and end with one Completed entry once they
sync. A `for N times` count is the number of done and open occurrence records, so
it converges without a counter; skipped records are left out of the count on every
device and on the server. The shared fixture `web/src/lib/series.fixture.json` pins
acting on one occurrence, the jump over exceptions and the repair to the same
answers on the devices and the server.

A habit's skip writes the same record id a completion writes, with every field of
the record in one batch under one timestamp. Two devices that skip the same day
therefore end with one skipped record, and when one device completes a day while
another skips it, per-field last-writer-wins keeps the later batch whole: the day
reads as done or as skipped, never as a mix, and the streak is unbroken either
way. A completion through the REST API, CalDAV or an assistant writes the
record whole too, with `skipped: false`, so the later of a skip and a completion
of the same day wins.

Skipped a day by mistake? While [Habits](habits.md) is on, choose the day in the
thread or the month grid and pick **Done**, **Tiny version**, **Skipped** or
**Clear**: the first three write that date's record (the same derived id) without
moving the series, and Clear tombstones it so the day reads as missed. Two devices
editing the same day converge on the state written last.

The REST API behaves the same: `PATCH /api/v1/tasks/{id}` with a non-null
`completed_at` on a recurring task records the occurrence and moves the task (see
[api.md](api.md)).

Clients older than this feature keep working: they store the new fields without
showing them and complete a recurring task as a plain completion, which is
recovered by reopening it on an updated device.

## Habits

A recurring task can be tracked as a habit: turn on **Track as a habit** under
the repeat rule in the detail panel. The task stays an ordinary recurring task; the flag is the boolean
`habit` field, synced like any other. Its streaks and month history are computed
on each device from the series and its occurrence records
(`web/src/lib/habits.ts`, pinned by `web/src/lib/habits.vectors.json`); nothing
about them is stored and the server computes nothing, so two devices with the same
rows show the same numbers, offline too. A task whose rule is removed keeps the
flag but shows no habit statistics until it has a rule again. A habit with an
`after completion` rule (`every 2 days after completion`, **Every few days** in the
habit form) counts from the day it was last kept: any day can be checked in, the
check-in is for the day it is made, and the next one is that many days later; the
days in between rest, and only a day it was due and not kept reads as missed. An
avoidance habit needs a calendar rule. A target habit ("3 times a week") keeps the rule `every day`
and is measured over weeks or months instead of scheduled days, and an amount
habit's days add up the devices' tallies ([Targets and amounts](habit-targets.md)).

The rules:

- **Scheduled days** are the dates the rule matches plus every date that has an
  occurrence record: a record proves the day was scheduled even if the rule
  changed since. Weekday and month rules match the date itself; interval rules
  (`every day`, `every 2 weeks`, `every month`) step back from the current due
  date by the interval, months clamped to the month's length (`every month` due on
  the 31st was due on 28 February). Days before the habit's first record are not
  part of its history.
- **Done** and **skipped** days have a record. A **missed** day is a scheduled day
  before the current occurrence without one. A record counts on the date it stands
  for: Wednesday's occurrence moved to Thursday and done there marks Wednesday done,
  and Thursday stays unscheduled. An open record (moved, still to do) is pending on
  its date until it is done or skipped, and missed once the series is past it. A day
  done or skipped ahead of time shows in the grid at once and joins the streak once
  the series reaches it.
- The **current occurrence** (the task's due date) is **pending**: it never breaks
  the streak, whatever today is. Once the day has passed the streak chip says it
  is at risk.
- The **streak** counts done days walking back from the scheduled day before the
  current occurrence, until the first missed day. A skipped day keeps the chain
  without adding to it. Unscheduled days (Tuesday for `every mon, wed, fri`)
  are never missed.
- The **best** streak is the longest such run in the habit's history.
- A day logged as the habit's **tiny version** (the record's `tiny` field) counts
  as done for the streaks and every number below, and the grid shows it half filled.
- **Kept** is the number of done days (tiny included) among the last seven
  scheduled days before the current occurrence, shown as "N of M", M being seven or
  fewer for a young habit. Seven scheduled days, not seven calendar days: a weekly
  habit reads its last seven sessions.
- **Strength** is an exponential moving average over the scheduled days, oldest
  first, from 0: `s = s × (1 − a) + a × v`, `v` 1 for a done day and 0 for a missed
  one, skipped days leaving it unchanged, the current day counted once it is done.
  `a = 1 − 0.5^(√f / 13)`, `f` being the rule's scheduled days per day (over the 364
  days up to the current occurrence: 1 for `every day`, 3/7 for three a week), so
  one miss after 60 kept days costs about five points and the score means the same
  for daily and weekly habits. It is shown rounded, 0 to 100.
- **At risk**: the two latest scheduled days before the current occurrence were both
  missed. **Back on track**: the latest one is done after two or more missed.
- A **graduated** habit (`habit_graduated_at` set, and its rule's `until` set to the
  last scheduled day before graduating) is in no list, projection, reminder or Today
  limit. **Resume** starts a new piece of its [lineage](#this-and-following) on the
  logical today, so the days in between are outside every piece's range and read as
  unscheduled.

Catching up after being overdue leaves missed days, because that is what
happened: `every day` due Monday and completed on Wednesday records Monday and
moves to Thursday, so Tuesday and Wednesday read as missed and the streak starts
again. A rule change rewrites only which past days without a record read as
missed; done and skipped days stay.

With a [day start](dates-and-times.md#when-a-day-ends) after midnight, "today"
for a habit is the day you are living in. A habit due on the 14th and done at
01:30 on the 15th with a day start of 04:00 records the 14th, its usual record
(the record's day is always the occurrence's due date), counts in the streak,
and the 15th is pending and not at risk until 04:00 on the 16th.

The month grid marks each day as done (check mark), the tiny version (half
filled), skipped (dash), missed (dashed outline, never a danger colour), pending
(circle) or upcoming, with the date and state as each
day's accessible name ("6 October, skipped"). Arrow keys move by a day or a
week, Home and End jump to the month's first and last day, and Page Up and Page
Down change the month.

The REST API, CalDAV and assistant tools complete a habit like any recurring task,
which records a done day; the API's and CalDAV's occurrence routes can also skip a
day (`POST …/occurrences/{date}/skip`, a client's EXDATE). The API reads and writes `habit`
as a plain boolean, assistant results carry `habit: true`, and CalDAV serves a
habit as an ordinary recurring VTODO.

## Encrypted accounts

On an account with [end-to-end encryption](e2ee.md) a device encrypts the content it
copies into a record itself, because a ciphertext belongs to one task id. The server
cannot read the series' title, so the records it writes (a REST or CalDAV completion,
skip or move) carry no title or notes; the first unlocked device that syncs fills them
in from the series, encrypted for the record.

## Not covered yet

- A completion-relative series' future dates cannot be acted on one by one or split.
- Pieces of a split series cannot be merged back into one series.
- The vault counts `for N times` per piece, not over the lineage.
- Missed past occurrences (before the current one) cannot be completed later.
- A skipped occurrence is not shown anywhere apart from a habit's grid; there is no
  "restore" for it after the Undo is gone.
- Calendar sync to your own calendar keeps writing the next occurrence only.
- An older client that moves a record to the Trash frees its date until the Trash
  is emptied; once purged, that date cannot get a record again.
