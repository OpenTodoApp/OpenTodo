# Design

## Context

Two editors set a task's date. The row's calendar button opens "Do on" (`RowSchedule` → `WhenControl` → `DatePicker compact`): a field, the quick choices and `CalendarGrid`, always shown. "Pick a date…" in the Actions menu (`BulkDialogHost`) and in Today's Earlier Reschedule (`GroupDateDialog`) open "Date for N tasks", a `Dialog` holding a `DateField` with `value={null}`: a field and a calendar button whose `Popover` holds the same `CalendarGrid`. The dialog never knew the tasks' date.

## Decisions

### D1. The same calendar, shown under the field

`DateField` gains `inlineCalendar`: the `CalendarGrid` the popover held renders under the field, compact as in "Do on", and the calendar button goes. One dialog component, `DateForTasksDialog`, replaces the two copies. No new calendar, no new strings.

Rejected: putting `DatePicker` (the "Do on" editor) in the dialog. Its quick choices repeat the Date submenu the dialog was opened from (Today, Tomorrow, Next week, No date), and its field reads a time ("tomorrow 3pm") the bulk date path does not write.

### D2. Which month opens

The dialog reads the tasks when it opens. When every task has the same due date, that date fills the field, is selected in the calendar and sets the month. When they differ, or one has no date, the field stays empty, nothing is selected and the calendar opens on today's month, with today marked.

A shared date before today also opens on today's month with an empty field: those are the tasks Earlier's Reschedule moves on, always overdue, and their past month is not where the new date lies.

Rejected: the first task's date, or the earliest. A selected day says "this is the tasks' date"; for three tasks on three days it would be true of one and suggest the others share it. Today is the neutral anchor and where most rescheduling lands. A zoned due is read by its own date, as "Do on" reads it.

The read is local (a few rows from IndexedDB) and the dialog waits for it before it renders, so the calendar never opens on one month and jumps to another. It reads the ids it opened with: a parent's new id set never unmounts the open dialog.

### D3. Focus and keys

The field keeps focus, so typing works first, as before. Tab reaches the month buttons and then the calendar's one focusable day (roving tabindex); <kbd>Alt</kbd>+<kbd>↓</kbd> in the field moves focus to that day, as it used to open the popover. Arrows, Page Up and Page Down, Home, End, Enter and Space work as in every `CalendarGrid`; Escape closes the dialog. The grid keeps `role="grid"`, its month heading as its name and each day's full date as its label.

Typed text is applied by Enter or when focus leaves the field and the calendar together, not on every blur: Tab into the month keeps the dialog open, and the month takes no focus from a pointer press, so a day clicked after typing is the day picked.

On a touch-only device the field asks for focus only where there is a keyboard (`pickerField()`, touch-sheet-focus): the sheet takes focus and the on-screen keyboard does not cover the calendar.

### D4. Picking the same date, emptying the field

A day picked in the inline calendar is always reported, even the current value, so picking the tasks' own date closes the dialog without a write or an Undo notice. An emptied field does nothing: No date is the Date submenu's own item.

## Interface budget

The dialog grows by the month (about 230 px at the compact day size). It stays one dialog with one scroll region; no chrome above a list, no task property, no sidebar destination and no shortcut is added (Alt+Down is the field's existing key). Below 640 px the dialog is the full-screen sheet it already was, and the month's seven columns fit 360 px as in "Do on".

## Data model

None. Writes go through the same bulk date paths (`runBulk` with `due`, `runGroupDue`) as before. No dependency; no effect on image size or memory.
