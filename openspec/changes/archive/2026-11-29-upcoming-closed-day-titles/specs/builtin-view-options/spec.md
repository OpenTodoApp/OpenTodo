## MODIFIED Requirements

### Requirement: Calm Upcoming
Upcoming's display panel SHALL offer **Later days**: Summarised (the default) or In full. The choice is stored in the user's synced preferences for Upcoming, is written locally first, works offline and converges by last-writer-wins. An empty or unknown value reads as Summarised.

While Summarised is chosen:
- The first three days that have tasks SHALL be listed in full, as today.
- Every later day SHALL be a closed group bar showing the day, its task count and, in the faint tone and cut with an ellipsis, the titles of its first tasks.
- Activating a bar, or → or Enter on it, SHALL open that day in place, and ← SHALL close it again. Opening and closing are kept on the device only, like other collapsed groups.
- `j` and `k` SHALL move between visible rows and closed bars.
- Dropping a dragged task on a closed bar SHALL move the task to that day.
- A day's calendar events, when shown, SHALL count toward neither the three days nor the bar's count.

With either choice, every closed day bar in Upcoming that holds tasks SHALL read the same, whether the summary closed it or the user collapsed it (Today as one group or in its parts, and Tomorrow, included): the day, its task count and the faint, ellipsis-cut titles of its first tasks. A day with only calendar events SHALL keep its plain bar when closed.

Everything is presentation only: nothing is written by opening or closing a day.

#### Scenario: A full fortnight
- **WHEN** Upcoming holds tasks on twelve of the next fourteen days and Later days is Summarised
- **THEN** the first three of those days are listed in full, and each of the nine later days is one bar such as "Thu 19 Nov · 6 · Dentist, Pay rent, Call Ana…"

#### Scenario: Open a day
- **WHEN** the user moves to the bar of Thursday with `j` and presses Enter
- **THEN** Thursday's six tasks are listed under its bar, ← closes them again, and the other bars stay closed

#### Scenario: Everything in full
- **WHEN** the user chooses In full in Upcoming's display panel on the laptop
- **THEN** every day is listed in full there at once and on the phone after sync

#### Scenario: A day closed by hand
- **WHEN** the user collapses Tomorrow, which holds "Dentist", "Pay rent" and "Call Ana" and one more task, in Upcoming, or collapses any day while Later days is In full
- **THEN** its bar reads "Tomorrow · 4 · Dentist, Pay rent, Call Ana…", as a summarised day's bar does

#### Scenario: Drop on a closed day
- **WHEN** the user drags a task from Tomorrow onto the closed bar of Monday
- **THEN** the task is due Monday, Monday's count rises by one, and Undo puts it back
