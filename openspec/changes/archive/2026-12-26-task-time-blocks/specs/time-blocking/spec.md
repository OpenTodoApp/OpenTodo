## ADDED Requirements

### Requirement: Several time blocks for one task
A task SHALL have an additive `time_blocks` field: an array of at most 20 entries `{date: "YYYY-MM-DD", time: "HH:MM", minutes: n}` with an existing date, a wall time from 00:00 to 23:59 and a whole number of minutes from 1 to 1440, default empty. With a due time, the task's blocks SHALL be the one at its due time with its estimate and one per entry, each drawn on its own day in Day and Week in the task's hue with its completion circle, and, when there is more than one, labelled with its place among them in time order ("2 of 3"). An entry identical to the due block SHALL be drawn once. Each block SHALL count toward the capacity of its own day. A task with no entries SHALL behave exactly as before. The field SHALL be written through the operation log as one whole value, applied locally first, queued offline and converging by last-writer-wins; a malformed value SHALL be rejected as invalid and leave the field unchanged. A client that does not know the field SHALL keep and forward it.

#### Scenario: Three blocks in a week
- **WHEN** "Proofread the manuscript" is due Friday at 13:00 with 180 minutes and lists Monday and Wednesday at 09:00 for 180 minutes
- **THEN** the Week shows three blocks of the task, labelled "1 of 3" on Monday, "2 of 3" on Wednesday and "3 of 3" on Friday, and each of those days counts 3 hours of capacity for it

#### Scenario: Invalid blocks
- **WHEN** a client writes an entry with 0 minutes, a time of 24:00, an unknown member or a 21st entry
- **THEN** the write is rejected as invalid and the task's blocks are unchanged

#### Scenario: Offline and two devices
- **WHEN** device A adds a block while device B moves another block of the same task, both offline, and both sync
- **THEN** every device shows the same blocks: those written with the greater timestamp

### Requirement: Adding and changing blocks
In Day and Week, dragging a task's block with `Alt` (Option) held SHALL add a block of the same length at the drop place instead of moving it; a plain drag SHALL move only the dragged block, and its edges SHALL change only that block, as for a single block. The task panel SHALL offer, for an open task with a due time that neither repeats nor has a time zone, **Add a block**, which adds a block on the next day at the same time and length as the last block; with more than one block the panel SHALL list them in time order with their total ("9 h"), each with a date, a start and a length that can be changed from the keyboard and a remove button. After any of these changes the latest block SHALL be the task's due date, time and estimate and the others SHALL be its entries, written in one batch with one Undo. Removing a block until one is left SHALL leave a task with one block, as before.

#### Scenario: Add with Alt
- **WHEN** the user holds Alt and drags Monday's 09:00 block of a task with a 180-minute estimate onto Wednesday 09:00
- **THEN** the task has blocks on Monday and Wednesday at 09:00, its due is Wednesday at 09:00 with 180 minutes, and one Undo removes the new block

#### Scenario: Move one block
- **WHEN** a task has blocks on Monday and Wednesday at 09:00 and the user drags Monday's block to Tuesday at 14:00 without Alt
- **THEN** the blocks are Tuesday 14:00 and Wednesday 09:00, and nothing else of the task changes

#### Scenario: From the keyboard
- **WHEN** the panel of a task due Monday at 09:00 for 60 minutes is open and the user activates Add a block, then changes the new block's start to 10:00
- **THEN** the task has blocks on Monday at 09:00 and Tuesday at 10:00 of 60 minutes, and the panel shows "2 h"

#### Scenario: Not offered on a repeating task
- **WHEN** the panel of a task that repeats every week is open
- **THEN** it offers no Add a block

### Requirement: Blocks when a task is completed
A block whose time passes SHALL NOT complete its task, nor change it. Completing a task SHALL remove, in the same batch, the entries whose start is after the moment of completion; entries that have started SHALL stay and be drawn as past while completed tasks are shown. Undo of the completion SHALL restore the removed entries.

#### Scenario: Done early
- **WHEN** a task has blocks on Monday, Wednesday and Friday at 09:00 and the user completes it on Wednesday at 12:30
- **THEN** Monday's and Wednesday's blocks stay as the record and Friday's is removed
