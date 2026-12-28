## MODIFIED Requirements

### Requirement: Quiet subtask checklist
The Subtasks section of the task panel and the task page SHALL be a heading followed by a checklist:
- The heading SHALL carry the section's weight: "Subtasks" at the label size in medium weight, the count "2 of 5" and the progress bar.
- Each subtask SHALL be a quiet checklist row: a 16 px checkbox and the title in the default tone at the body size, with no border, no background and no icon of its own.
- A completed subtask SHALL read in the faint tone with its strike. Completed subtasks SHALL fold into one line after the checklist, "2 completed" and Show, so the open ones stay together (GitHub issue #3805); Show lists them in their places and the line then reads Hide completed. A subtask ticked while the section is shown SHALL stay in view until the task is shown again. The count in the heading SHALL stay as it is. Nothing of this is stored or synced. In an expanded row the same applies.
- The row's actions SHALL appear on hover or focus within it, always on a coarse pointer.
- The add field SHALL be the last row, reading "Add a subtask" in the faint tone until focused.

Ticking and editing write through the usual task operations, offline included, converging by per-field last-writer-wins.

#### Scenario: Heading and items
- **WHEN** a task has five subtasks, two done
- **THEN** the section shows "Subtasks", "2 of 5" and the progress bar in its heading, then the three open ones as checklist rows without borders and the line "2 completed" with Show, which shows the two done ones in the faint tone with their strike

#### Scenario: Tick offline
- **WHEN** the device is offline and the user ticks a subtask in the panel
- **THEN** the row is shown done at once, the heading reads "3 of 5", and the change syncs on reconnect

#### Scenario: A subtask ticked stays in view
- **WHEN** a task has five subtasks, two done and folded, and the user ticks a third
- **THEN** the third stays in its place, done, and the line still reads "2 completed" until the task is shown again
