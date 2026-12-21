## ADDED Requirements

### Requirement: Subtask dates and labels in a task's Subtasks
In the Subtasks list of a task, in the task panel, on the task page, on the phone task page and in an expanded row, each open subtask SHALL show after its title its do date, in the words and due-ladder tone of a list row (an earlier day in the danger tone), and, from 768 px, its labels, the first as a chip followed by "+n" for the others; below 768 px the title keeps the room and the date alone shows, as on a phone row. A subtask without a date or labels SHALL show nothing in their place, and a completed subtask SHALL show neither. Nothing SHALL be stored or written: the facts are read from the subtasks the device holds, offline included, and follow synced changes to their dates and labels.

#### Scenario: Date and label on a subtask
- **WHEN** a task's subtask "Paint" is due tomorrow and labelled "errand"
- **THEN** its line in the task's Subtasks reads "Paint", the chip "errand" and "Tomorrow"

#### Scenario: A subtask from an earlier day
- **WHEN** a subtask was due two days ago and is still open
- **THEN** its date is in the danger tone, as in the list

#### Scenario: Completed subtask
- **WHEN** the user completes "Paint"
- **THEN** its line shows neither the date nor the label
