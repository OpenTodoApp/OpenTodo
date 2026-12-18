# Design

## Context

TickTick's habit export is an `.xlsx` workbook. A user posted the layout of one sheet in issue #2699: the basic information in one cell (lines `Habit Name: …`, `Quote: …`, `Habit Status: NORMAL|ARCHIVED`, `Goal: 1 Count/day`, `Section: …`, `Reminder: 20:00`, `Frequency: every day`), then `Date:<from>~<to>`, then a log table `Date | Time | Status | Total check-ins | Mood | Habit Log` with the newest day first and statuses `Completed` and `Uncompleted`. The sample file itself could not be fetched; the test fixture is synthetic, built from that layout.

## Decisions

### D1. Read the workbook with the standard library

An `.xlsx` is a ZIP of XML parts. `readXLSX` unpacks it with `readArchive` (the existing ZIP limits: 1,000 entries, ten times the upload limit unpacked, sizes checked while reading), reads `xl/workbook.xml` and its relationships for the sheet order, the shared strings, and each sheet's rows with a streaming `encoding/xml` decoder. Bounds: 500 sheets, `MaxRows` rows per sheet and log entries per file, 64 columns per row (a sparse far-right cell is ignored rather than allocated), 32,767 bytes per cell. Formulas are never evaluated; a cell reads as its cached value. No dependency, no effect on image size; memory is bounded by the archive limit as for every ZIP import.

`Parse` reads a ZIP that holds `xl/workbook.xml` as one file of this format instead of an archive of files. Choosing another format for a workbook is refused with a message naming the workbook.

### D2. A habit is a task row with a Habit

A profile row gains `Habit` (target and period, amount and unit, graduated, check-ins). The planner creates the series like any task row (title, rule, origin `{import, ticktick, habit:<name>}`), adds the habit fields, and writes each check-in as the occurrence record the app writes when a day is logged (`opsync.HabitRecordFields`, id `OccurrenceID(series, date)`): `completed_at` at the logged time, `skipped` for a day not achieved, the note in `description`. An amount habit's day count is one `habit_tally` row of the device `import`. A partial day (not achieved, with check-ins, on an amount habit) is its tally only, as in the app. Several log rows for one day become one record. Days after today are left out. All writes go through the op log in the import job; undo tombstones the records with the tasks and the tallies by kind.

The series' first open date is today, or the next scheduled day while the log already holds that day, so a habit done today is not offered again.

### D3. Mapping

- Frequency: a rule the recurrence grammar reads (`every day`, `every mon, wed`); "N days per week/month" becomes a target on every day; anything else is every day with a warning.
- Goal: "N <unit>/day" with N above 1 is an amount habit (unit `Count` is none, step 1); 1 a day is a plain habit.
- Archived: graduated at the last check-in.
- Mood and log text: the day's note ("Mood: happy", then the text).
- Reminders and sections are not imported; the preview's notes name reminders.
- Duplicate detection: the source id `ticktick-habit:<name>`, as for other imports.

## Data model impact

None: `habit`, `habit_target`, `habit_period`, `habit_amount`, `habit_step`, `habit_unit`, `habit_graduated_at`, occurrence records and `habit_tally` exist. Offline devices receive the habits and their history as ordinary ops on their next sync, and they converge like any import.

## Interface budget

The import screen gains one option in its existing Format menu; no new control, row or shortcut.

## Risks

The real file may differ from the posted layout (statuses, frequency wording, dates stored as numbers). The reader accepts dates as text or Excel serials and times as text or day fractions, and finds the header by its columns, not its row. The reporter is asked to try it once released.
