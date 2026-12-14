## ADDED Requirements

### Requirement: The ghost of a drag names its times
While a task, a slot or an event is dragged, resized or placed on the Day or Week grid, its dashed ghost SHALL read its start and end time first and, for a resize, the length it would take, then as many lines of its title as fit under them, ending with an ellipsis when the title does not fit; nothing SHALL be drawn outside the ghost, so a long title never hides the times. A ghost too short for the times and one title line SHALL read its start time and its title on one line. The ghost writes nothing: what a drop writes is unchanged, offline and on sync.

#### Scenario: Resize a task with a long title
- **WHEN** the user drags the lower edge of the 09:00 block "Prepare the quarterly report for the whole team" until it would end at 10:30
- **THEN** the ghost reads "09:00–10:30 1h 30m" on its first line and the title on the lines under it, cut with an ellipsis where it does not fit

#### Scenario: Move a block
- **WHEN** the user drags a one-hour block to 14:00
- **THEN** the ghost reads "14:00–15:00" and the title, without a length
