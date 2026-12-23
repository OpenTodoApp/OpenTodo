## MODIFIED Requirements

### Requirement: Manual order of the day
Today and Upcoming SHALL share one personal day order: the existing synced `today_manual_order` list of the user's preferences (at most 500 task ids), so a task placed in Upcoming's Thursday keeps that place in Today on Thursday. Under Manual order, a group's tasks SHALL be listed with the placed ones in the stored order and the others after them in Due date order, so nothing moves until the user moves something.

A drag among the rows of one group, `Alt+Up` and `Alt+Down` (with Shift, to the first or last place of the group), Vim `Shift+K` and `Shift+J`, and Move up, Move down, Move to top and Move to bottom in the row menu SHALL place the task within its group and do nothing at the group's edge: in Today, within its part of the day, project, deadline, priority or label group; in Upcoming, within its day, and while day parts are on, within its part of that day. A move made while the page is shown in another order SHALL switch that page to Manual order in the same batch, keeping the displayed order of the other tasks.

A drop at a line between the rows of another group SHALL write that group's value and the place in one batch with one Undo:
- in Upcoming, on another day, the task's date as a drop on that day does; while day parts are on, beside a row of another part, that part;
- in Today grouped by Time of day, in another part, the part (`day_part` and `evening`), keeping any due time;
- in Today grouped by Project, as OpenSpec manual-ordering "Project-group drops in Today".

Under Deadline, Priority, Label or None, a drop SHALL stay within the task's group, so a drop never changes a deadline. A task with a due time SHALL not be dropped into the group of tasks with no part, since its time places it. Blocked, Waiting for a slot and Done today SHALL take no drop line, and Earlier SHALL take none either; a task dragged from Today's Earlier to a line of the day's own groups SHALL be planned for today as a drop on today's day group plans it (its date, keeping its time and zone; a task listed by a passed deadline keeps the deadline), with that group's part, in the same batch with one Undo (GitHub issue #3487). A drop on the heading of Today, Morning, Afternoon or This Evening SHALL write that part, with day parts on or off, and SHALL also plan a task from Earlier for today; a series whose today is already taken by one of its records SHALL be refused there as on a day. With Start with Today on, Upcoming's Today groups (Today, Morning, Afternoon, This Evening, and the groups of another grouping chosen for Today except Project) SHALL be part of the day order: under Upcoming's Manual order they SHALL list their tasks in the day order, and a line there SHALL write today's date for a task from another day and, in Today, Morning, Afternoon or This Evening, that group's part (GitHub issue #3429). A date or part changed any other way SHALL keep the task's place in the list. A move SHALL drop completed and deleted ids from the list. Each move SHALL be applied locally first, work offline and converge by last-writer-wins on the whole list, as a saved view's manual order does; a date or part in the same batch converges per field. Reset of Today's display options SHALL clear the list. Viewers of a shared project SHALL be able to order their own day, because the list is theirs, and SHALL not change a date or part by a drop.

#### Scenario: Rearranging tomorrow
- **WHEN** Upcoming is ordered by Manual order and the user drags "Call the bank" above "Gym" on Thursday
- **THEN** Thursday lists "Call the bank" before "Gym", and on Thursday Today lists them in that order too

#### Scenario: Onto another day at a line
- **WHEN** Upcoming is ordered by Due date and the user drags "Call Ada" from Wednesday to the line between "Gym" and "Shop" on Thursday
- **THEN** "Call Ada" is due Thursday and listed between them, Upcoming's order is Manual order, and one Undo puts back its date, its place and the order

#### Scenario: Into the evening
- **WHEN** Today is grouped by Time of day under Manual order and the user drags an untimed task between the two tasks under This Evening
- **THEN** the task is set to Evening and listed between them, and one Undo puts it back where it was with its part

#### Scenario: A date edited elsewhere
- **WHEN** a task placed on Thursday is moved to Friday from its When field
- **THEN** the day order is not written, and the task is listed on Friday by the rank it already had

#### Scenario: Keyboard at the edge
- **WHEN** the first task under Morning is selected in Today under Manual order and the user presses Alt+Up
- **THEN** nothing changes and no operation is queued

#### Scenario: Offline on two devices
- **WHEN** a phone and a laptop each reorder Today offline and then sync
- **THEN** both show the order written last, every task listed exactly once

#### Scenario: An older client
- **WHEN** Upcoming is ordered by Manual order and a client from before this change opens Upcoming
- **THEN** it shows Upcoming in Due date order and writes nothing

#### Scenario: Rearranging today in Upcoming
- **WHEN** Start with Today is on, Upcoming is ordered by Manual order and the user drags "Gym" above "Call the bank" in Upcoming's Today group
- **THEN** a drop line shows, Upcoming's Today lists "Gym" first, its date is unchanged, and Today under Manual order lists them in that order too

#### Scenario: From tomorrow into today in Upcoming
- **WHEN** Start with Today is on and the user drags "Call Ada" from Tomorrow to the line between two tasks of Upcoming's This Evening
- **THEN** "Call Ada" is due today in the evening and listed between them, and one Undo puts back its date, its part and its place

#### Scenario: A late task into the morning
- **WHEN** "Call the bank" was due yesterday, Today is grouped by Time of day, and the user drags it to the line under the first task of Morning
- **THEN** it is due today, set to Morning, listed there, and one Undo puts back its date, its part and the order

#### Scenario: A late task onto Today's heading
- **WHEN** day parts are off, "Call the bank" was due two days ago, and the user drops it on the Today heading
- **THEN** it is due today, and the toast says "Scheduled for today" with Undo
