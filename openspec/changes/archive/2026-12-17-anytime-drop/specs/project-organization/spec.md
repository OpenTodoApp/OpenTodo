## ADDED Requirements

### Requirement: Drop a task on Anytime
A task dragged from a list or a board SHALL be droppable on the Anytime entry of the sidebar. While the pointer is over it, Anytime SHALL show the drop ring and the list SHALL not show a drop line. Dropping SHALL clear the task's schedule (do-on date, start, time sector, evening and part of the day) as "Move to the Inbox" clears it, keeping its project, priority and deadline, through the operation log, and a toast SHALL read "Date removed from 1 task" with Undo. A repeating task SHALL keep its schedule, since clearing its date would end the series, and the toast SHALL say that it stays scheduled because it repeats. When the dragged task is part of the bulk selection, every selected task SHALL be cleared as one batch, and tasks without a schedule SHALL write nothing. Dropping a task the user may not edit, or pressing Escape, SHALL change nothing. The change SHALL apply locally at once, work offline through the outbox and converge per field like any date edit.

#### Scenario: Drop on Anytime
- **WHEN** the user drags "Report" of "Work", due today at 09:30 with a deadline on the 30th, from Today onto Anytime in the sidebar
- **THEN** "Report" has no do-on date, stays in "Work" with its deadline, and the toast reads "Date removed from 1 task" with Undo

#### Scenario: Several selected tasks
- **WHEN** two selected dated tasks and one daily "Water plants" are dropped on Anytime
- **THEN** the two lose their dates in one batch, "Water plants" keeps its date, the toast reads "Date removed from 2 tasks · “Water plants” repeats, so it stays scheduled", and one Undo restores both dates

#### Scenario: Viewer of a shared project
- **WHEN** the user drags a task of a project where they are a viewer onto Anytime
- **THEN** nothing changes

#### Scenario: Offline
- **WHEN** the phone is offline and the user drops a dated task on Anytime, and the laptop renames the same task meanwhile
- **THEN** the task has no date at once, and after both sync every device shows the renamed task without a date
