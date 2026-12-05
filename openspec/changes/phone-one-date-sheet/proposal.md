# Proposal

## Why

On a phone a task's date is picked in two different sheets, depending on where the person starts (GitHub issue [#2260](https://github.com/OpenTodoApp/OpenTodo/issues/2260)). A swipe to the left and the task page's Do row open the phone date sheet: the quick choices with their dates, the month, the time row. "Schedule…" in a row's menu (a touch hold, or More) opens the earlier Schedule sheet instead: a plain list with Today, Tomorrow, Next week, "Pick a day…" and Someday, where a specific day takes an extra step into a date field. The same action looks and works differently, and the slower one is a tap away from the faster.

## What Changes

Below 768 px only:

- **"Schedule…" in a row's menu opens the phone date sheet,** the same sheet a swipe to the left opens: the quick choices, the month one tap away from any day, the time row, Someday, Clear. The list sheet with "Pick a day…" is no longer shown on a phone.
- **The day's slots move into the date sheet.** When the sheet schedules a row (from the swipe or the menu) it lists the slots of today and of the task's day ("Add to Admin 16:00") under the month, as the list sheet did, so nothing the list sheet offered is lost; the swipe gains them too.
- **A day picked to schedule a row is one "Rescheduled" step** with Undo, and takes a parked task out of Someday, as the list sheet's choices did. Picking from the task page's Do row writes as before.

Every choice writes the fields the same choice writes today, locally first, so offline use and sync are unchanged.

Out of scope: from 768 px (a tablet with touch keeps the list sheet, and the desktop its Do on editor); the scheduling sheet of Process the Inbox, whose choices count back from the deadline; the quick add sheet's date tool; the Android and iOS shells (the phone UI is the web app inside them).

Advances the ROADMAP item "Shells that feel native" (the phone reads like an app, `mobile/AUDIT.md`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `phone-ui`: one requirement added, one date sheet for every way of scheduling a task on a phone.

## Impact

- `web/src/app/task-list/rowDraw.ts` (a draw context for the Schedule sheet, as for the row), `web/src/app/task-list/RowSwipe.tsx` (the host draws the phone's sheet when given one; the slot choices become a hook), `web/src/phone/PhoneChrome.tsx` (gives the sheet), `web/src/phone/screens/TaskDateSheet.tsx` (schedule mode: Someday, the slots, the Rescheduled step), `web/src/phone/screens/PhoneTaskRow.tsx`.
- Tests in `web/src/phone/phoneDateSheet.test.tsx`; `docs/phone-screens.md`; `changelog.d/Changed/phone-one-date-sheet.md`.
- No op field, no route, no server change, no environment variable, no dependency, no new string.
