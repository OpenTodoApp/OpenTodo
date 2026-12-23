## MODIFIED Requirements

### Requirement: A task's right-click menu in the calendar
A right-click on a task in the Day, Week, Month and Plan views of the calendar (a block on the grid, a row of a day's unscheduled lane, a span bar, a Month or Plan row, a task inside a slot) SHALL open that task's actions menu, the same menu a task row in a list opens with the same items, pickers and Undo, positioned at the pointer, and SHALL suppress the browser's own menu over the task. A done occurrence shown in the calendar SHALL get the same menu, whose first action reopens it. A skipped occurrence SHALL be drawn only while completed tasks are shown, marked Skipped and not struck through, and its menu's first action SHALL reopen it as an open occurrence on its date, no longer skipped, so a skip made by mistake can be taken back; Move to Trash on open occurrences, which skips them, SHALL say in its toast that they were skipped, with Undo, and SHALL NOT offer Show Trash. A projected occurrence SHALL keep its own occurrence menu, an empty place SHALL keep the calendar's add menu, and an event of a connected calendar SHALL keep the browser's menu. A `contextmenu` raised by touch over a task SHALL be suppressed but SHALL NOT open the menu, because the long press drags the task; while a drag is lifted, a right-click SHALL do nothing. The menu SHALL load on first use, outside the first load.

#### Scenario: Complete from the calendar
- **WHEN** the user right-clicks a date-only task in Wednesday's lane in Week and chooses Complete
- **THEN** the task is completed, with Undo, without opening it

#### Scenario: A skipped occurrence
- **WHEN** completed tasks are shown and an occurrence of a repeating task was skipped
- **THEN** the calendar draws it marked Skipped, not struck through, and its menu offers Reopen, which brings it back as an open task on that date

#### Scenario: Trash a moved occurrence
- **WHEN** completed tasks are shown and the user right-clicks the 9:00 block of a daily task's occurrence moved to that time, and chooses Move to Trash
- **THEN** the occurrence is skipped and drawn as Skipped, not struck through like a done task, and the toast says "1 occurrence skipped" with Undo

#### Scenario: A projection keeps its menu
- **WHEN** the user right-clicks a projected future occurrence
- **THEN** the occurrence menu opens (Open, Complete this occurrence, Skip this occurrence, Move to…), not the task's actions menu
