# Proposal

## Why

A task's date can be changed from two places that look alike and work differently (GitHub issue 2256). The row's calendar button opens "Do on" with a date field and the month calendar. The Actions menu's Date → "Pick a date…" (right-click, touch hold, `.`, the selection bar) opens "Date for N tasks" with only a focused date field; its month calendar is one more click away, behind the field's calendar button. Today's Earlier group's Reschedule → "Pick a date…" opens the same dialog. The extra click makes the same action feel inconsistent, and without the month there is no way to see which weekday a date falls on before typing it.

## What Changes

- **"Date for N tasks" shows the month calendar at once**, under the date field, the same calendar the row's "Do on" shows. The field keeps focus, so typing still works first; a day can be picked straight away. The field's calendar button goes: the calendar is already there.
- **The month it opens on:** the tasks' date when every task in the dialog has the same one, shown in the field and selected in the calendar; otherwise today's month, the field empty and nothing selected. Today is marked as everywhere else.
- Picking the date the tasks already have closes the dialog without a write; emptying the field does nothing (No date is the menu's own item).
- On a touch-only device the field waits for a tap, as the "Do on" sheet's does, so the on-screen keyboard does not cover the calendar.

Out of scope: the row's "Do on" popover, the quick choices (the menu's Date submenu already offers Today, Tomorrow, Next week and No date), the phone interface's own date sheet (`web/src/phone`), and other date fields. Advances the ROADMAP's "UX polish (2026-11 feedback)".

No data change, no op schema change, no new environment variable. Not **BREAKING**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `action-menus`: the date step of "Pick a date…" shows its calendar at once and opens on the tasks' shared date.

## Impact

- `web/src/app/datetime/DateField.tsx` (`inlineCalendar`), new `web/src/app/bulk/DateForTasksDialog.tsx`, used by `web/src/app/bulk/BulkActions.tsx` (`BulkDialogHost`) and `web/src/app/task-list/EarlierActions.tsx`.
- No new strings.
- Docs: `docs/bulk-actions.md`.
- Baselines: new story `task-date-and-time-fields--date-for-tasks-dialog`.
