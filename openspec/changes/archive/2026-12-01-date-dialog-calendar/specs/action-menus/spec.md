## ADDED Requirements

### Requirement: Date for tasks shows its calendar at once
The step that "Pick a date…" opens, from a task's Actions menu or from Today's Earlier Reschedule, SHALL be titled "Date for N tasks" and SHALL show the date field, with keyboard focus where there is a keyboard, and, under it, the month calendar of the row's "Do on" editor, without a further click. A typed date and a picked day SHALL each set the date of every task in the step. When every task has the same date, today or later, the field SHALL show it and the calendar SHALL open on its month with that day selected; otherwise, a shared past date included, the field SHALL be empty and the calendar SHALL open on the current month with nothing selected. Today SHALL be marked whenever its month is shown. Picking the date the tasks already have SHALL close the step without a change. Typed text SHALL be applied by Enter or when focus leaves both the field and the calendar; moving focus into the calendar SHALL keep the step open, and a day clicked after typing SHALL be the date applied. The calendar SHALL be operable by keyboard (arrows by day and week, Page Up and Page Down by month, Enter picks) and each day SHALL be named by its full date. On a device without a keyboard the field SHALL wait for a tap, so the on-screen keyboard does not cover the calendar. The step SHALL fit a 360 px screen. It works offline; the date is written as by any other way in, so it converges as before.

#### Scenario: One task with a date
- **WHEN** the user right-clicks a task due 21 October, chooses Date and "Pick a date…"
- **THEN** "Date for 1 task" shows the focused field reading 21 October and, under it, October with the 21st selected

#### Scenario: Tasks with different dates
- **WHEN** three ticked tasks are due on three different days and the user chooses Date and "Pick a date…"
- **THEN** "Date for 3 tasks" shows an empty field and the current month with today marked and no day selected

#### Scenario: Pick a day straight away
- **WHEN** the dialog is open on October and the user clicks the 24th
- **THEN** the dialog closes and every task in it is due on 24 October, with Undo

#### Scenario: Type first
- **WHEN** the dialog opens and the user types "fri" and presses Enter
- **THEN** every task in it is due on the coming Friday

#### Scenario: Earlier's overdue tasks
- **WHEN** the user reschedules Today's Earlier group, whose tasks were all due 30 September, with "Pick a date…"
- **THEN** the field is empty and the calendar opens on the current month with today marked

#### Scenario: Type, then click a day
- **WHEN** the user types "fri" in the field and then clicks the 24th
- **THEN** the tasks are due on the 24th

#### Scenario: Keyboard into the calendar
- **WHEN** focus is in the field and the user presses Alt+Down, Down and Enter
- **THEN** focus moved to the selected day (or today), then a week later, and that day is the tasks' date

#### Scenario: On a phone
- **WHEN** the user reschedules Today's Earlier group with "Pick a date…" on a touch-only 360 px phone
- **THEN** the dialog shows the field and the whole month without a horizontal scroll, and the on-screen keyboard stays down until the field is tapped
