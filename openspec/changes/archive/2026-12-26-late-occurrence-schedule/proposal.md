## Why

A task due 21 December that repeats every year, picked for today in the Schedule sheet on 26 December, moved the whole series: next year's task became 26 December too, before it was even completed (#3650). Someone rescheduling a late task means this year's, not every year's.

## What Changes

- The Schedule sheets (the phone's date sheet from a swipe, the menu's Schedule… and the task page's Do row, and the wider screens' Schedule sheet) move only the late occurrence of an overdue series that repeats on calendar dates, as This occurrence does. The series keeps its dates.
- A series that repeats after completion, a series that is not overdue, and the task panel's When field (with its scope control) keep their behaviour.

## Impact

- Web: `app/undoable.ts` (`moveLateOccurrenceWithUndo`, loaded on use), `phone/screens/TaskDateSheet.tsx`, `app/task-list/RowSwipe.tsx`.
- Native lists open the same sheets, so Android and iOS follow.
- No op, route, setting or dependency.
