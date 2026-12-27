## ADDED Requirements

### Requirement: Slots in the desktop When editor
The Do on segment of the When editor SHALL list, under its calendar, the slots of today and of the task's Do on day that don't already hold the task, sorted by date and start time, at most four, each labelled with the slot's name and start time and, when it is not today, its day. Choosing one SHALL add the task to that slot as a drop on the slot does, with the same Undo and the same refusals. The list SHALL not show when there is no such slot or the user may not edit the task.

#### Scenario: Add to a slot from the task panel
- **WHEN** today has an "Admin" slot at 14:00 and the user opens When → Do on for "Reply to Marco" on a laptop
- **THEN** "Add to Admin 14:00" shows under the calendar, and choosing it puts the task in the slot's checklist, due today without a time

#### Scenario: No slots
- **WHEN** neither today nor the task's day has a slot
- **THEN** Do on shows no slot list
