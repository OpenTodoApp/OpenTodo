# A task's right-click menu in the calendar

## Why

GitHub issue #3060: in the calendar a right-click on a task brings up the browser's own menu, while a projected occurrence of a repeating task has its menu (Open, Complete this occurrence, Skip, Move to…) and a task row in a list has its actions menu. To complete, move or delete a task from the calendar a person has to open it first.

## What Changes

- A right-click on a task in Day, Week, Month and Plan (a block, a lane row, a span bar, a Month or Plan row, a task inside a slot) opens the same actions menu a list row opens, at the pointer: Complete or Reopen, Open details, Date…, Move to project…, Move to Trash and the rest, with the same Undo.
- A done or skipped occurrence shown in the calendar gets the same menu, with Reopen.
- A projected occurrence keeps its own menu; an empty place keeps the add menu; an event of a connected calendar keeps the browser's menu.
- A `contextmenu` raised by touch is only suppressed over a task: the long press drags it, as before. A right-click during a lifted drag does nothing.

No new op field, no route, no environment variable. The menu loads on first use.

## Out of scope

- A keyboard shortcut for the menu in the calendar: `.` keeps its current meaning there.
- The phone agendas (Week agenda, Today and Upcoming agendas) keep their own rows.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `action-menus`: a task's right-click menu in the calendar.
