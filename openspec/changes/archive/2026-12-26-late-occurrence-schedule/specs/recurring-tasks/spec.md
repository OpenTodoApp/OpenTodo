## ADDED Requirements

### Requirement: Scheduling a late occurrence
A new day picked in a Schedule sheet (the phone's date sheet, opened by a row's swipe, its menu's Schedule… or the task page's Do row, and the Schedule sheet of wider screens) for an open series that repeats on calendar dates and is due before today SHALL move only that occurrence, as "This occurrence only" does, in one step of undo history: the series SHALL keep its dates and stand on its next occurrence. A series that repeats after completion, a series that is not overdue, and Someday SHALL be written as before.

#### Scenario: A missed yearly task
- **WHEN** a task due 21 December 2026 repeats every year and, on 26 December, the user picks Today in its Schedule sheet
- **THEN** that occurrence is due 26 December, and the series' next date stays 21 December 2027

#### Scenario: Repeating after completion
- **WHEN** an overdue task repeats every 3 days after completion and the user picks Today
- **THEN** the task is due today as before
