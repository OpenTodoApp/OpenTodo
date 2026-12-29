# Design

## Context

`RowScheduleHost` (`web/src/app/task-list/RowSwipe.tsx`) is mounted once by the list chrome and the bulk list; a row's menu asks it for a task through `openRowSchedule`, because the menu and the row may unmount as the sheet opens. It draws `RowScheduleSheet`, the list sheet. The phone row's swipe does not go through it: since `phone-ui-trial` D10 it opens `TaskDateSheet` itself with Someday on. So the menu and the swipe of the same phone row open two different sheets.

## Decisions

### D1. The phone gives the host its sheet, as it gives the row

`rowDraw.ts` gains `ScheduleSheetDrawContext`, beside `TaskRowDrawContext` and `RowPreviewContext`, and `PhoneChrome` provides it with `TaskDateSheet` in schedule mode. `RowScheduleHost` draws what the context gives, or the list sheet without it. The phone UI imports nothing new from `src/app`, and `src/app` still does not import the phone UI.

Alternative: the menu checks the width and opens a phone sheet itself. Rejected: the menu would import the phone UI, and the host exists so that a sheet outlives its menu.

### D2. Schedule mode of the date sheet

`TaskDateSheet`'s `someday` flag becomes `schedule`: the sheet is scheduling a row. It then offers Someday (as before), lists the slot choices under the month, and writes a picked day with `calendarEditWithUndo` (one "Rescheduled" step that takes a parked task out of Someday and moves a series as one step), which is what the list sheet wrote. Opened from the task page it writes with `setDueWithUndo` as before. The slot choices move from `RowScheduleSheet` into a hook, `useSlotChoices`, that both sheets call.

The slots sit under the month and the time row, so the quick choices and the whole month stay visible on a 360×640 screen; they are 48 px rows in a phone card.

### D3. Interface budget

No new chrome, no new property, no new scroll region (the sheet already scrolls), no shortcut, no new string. The sheet the menu opens is the one the swipe already opened.

## Data model

None. Every choice writes the fields it wrote before. No dependency: no effect on the image size or memory.

## Risks

- A tablet with touch still has two sheets (out of scope); its list sheet stays as `task-list-presentation` "Swipe actions on rows" describes.
