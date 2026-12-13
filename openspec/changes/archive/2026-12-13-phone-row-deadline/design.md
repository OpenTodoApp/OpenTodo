## Decisions

- **D1 Words.** The fact reads as the desktop row's deadline (`describeDeadline`, deadline-dates): the countdown, or the compact date when the account shows deadlines as dates; an hourglass before it, as on the task page and the calendar rows. Its accessible name is the desktop row's, "Deadline <date>, <countdown>".
- **D2 Place.** Right after the date: the two dates are read together, and the deadline is more often the reason to look than the repeat or the project. With four facts at most, a task with a date, a deadline, subtasks and a repeat leaves its project and labels to the task page.
- **D3 Tone.** Danger when the countdown is overdue (on the day, after it, or planned after it); otherwise the row's muted text. The phone row has two tones (danger, accent), as the native widgets do; the desktop's warning for "within seven days" is left out to keep the row calm.
- **D4 Show on rows.** The list's Deadline choice hides it; a completed task never shows it, as on the desktop row.

## Data model

None: presentation only, it reads the task's `deadline` and the account's `deadline_dates`. Nothing is written, so it is the same offline and on every synced device.

## Interface budget

No new chrome; the fact takes one of the row's four places, within the 7 task properties.

## Size

No dependency; a few lines in the phone chunk, nothing in the entry bundle.
