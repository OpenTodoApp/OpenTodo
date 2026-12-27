## MODIFIED Requirements

### Requirement: Time tab and manual entries
The task panel SHALL have a Time tab listing the task's entries, newest first, each with its day, start and end times, duration, note and, in a shared project, who tracked it; a total; when any subtask at any depth (completed ones included, deleted ones not) has entries, a line "With subtasks" with the task's total plus theirs, which changes no other total, statistic or filter; and Start or Stop. The user SHALL add an entry by duration (`45m`, `1h30`, `90`) ending now or on a chosen day, or by start and end; edit the start, end and note of their own entries; and delete them. An end before the start SHALL be refused in the form. Entries SHALL be written offline and converge per field.

#### Scenario: Log past work
- **WHEN** the user opens the Time tab, enters `1h30` and saves
- **THEN** one closed entry of 90 minutes ending now appears at the top and the total grows by 1 h 30 m

#### Scenario: Edit an end time offline
- **WHEN** the device is offline and the user changes an entry's end from 10:30 to 10:45
- **THEN** the entry reads 15 minutes longer at once and the change syncs later; a concurrent note edit on another device keeps both changes, because they are separate fields

#### Scenario: End before start
- **WHEN** the user enters an end time earlier than the start
- **THEN** the form shows the error, saves nothing, and the entry is unchanged

#### Scenario: Who tracked what
- **WHEN** two members tracked a task of a shared project
- **THEN** each entry names its author and the total sums both; only the author's entries carry Edit and Delete

#### Scenario: Time of the subtasks
- **WHEN** "Prepare monthly report" has 30 minutes of its own and its subtasks have 45, 20 (a subtask of a subtask) and 10 minutes (completed)
- **THEN** its Time entries show "Total 30m" and under it "With subtasks 1h 45m", and Statistics still count each entry once
