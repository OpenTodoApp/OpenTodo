## Why

Five small evolutions people asked for, chosen in the enhancement triage of 1 January 2027: a habit with a weekly target cannot be put off to tomorrow (#3816), a parent task's time hides its subtasks' (#4243), time entries cannot be grouped by task (#4244), yearly and quarterly repeats on "the first Thursday" are not understood (#4057), and Loop Habit Tracker's history cannot come in (#4051).

## What Changes

- A habit with a target per week or month offers "Not today" on a due day: it moves to tomorrow (or its next day) with no record, so the target still counts.
- A task with subtasks shows its time with theirs, "2h with subtasks", in the row and in the details.
- Statistics' time entries group by entry, by task or by top-level task, remembered on the device.
- Quick add and the Repeat field read "every year on the first Thursday in January", "every year on the third Monday" (January), "every 3 months on the first Sunday" and "every other month on the last Monday", in each language's words, in the web app and on the server.
- Import reads Loop Habit Tracker's CSV export ZIP as habits with their done, skipped and amount days and notes; archived habits come in graduated.

## Impact

- Web: `lib/habitActions.ts`, `lib/timeEntries.ts`, `lib/entryGroups.ts`, `lib/nlp/recurrence.ts`, the habit menu, `TaskRow`, `Facets`, `StatsView`, the import screen, translations.
- Server: `internal/quickadd/recurrence.go` (the same phrases, shared vectors), `internal/importer` (a new `loop-habits` profile read from a ZIP, no new route, no network), `internal/origin` (the app's name), `ot import --format`.
- No op field, route or setting is added.
