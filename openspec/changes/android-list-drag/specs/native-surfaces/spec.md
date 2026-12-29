## ADDED Requirements

### Requirement: The Android list follows a drag
With Native screens on, in the Android app, once a row in a section that takes a drag is held, the list SHALL follow the finger until it is lifted, even when the row scrolls out of view. While the finger moves, the row SHALL be drawn under it, a faint stand-in SHALL stay in its place, and a line SHALL show where it will land, worked out from the item under the finger: above that row in its upper half, below it in its lower half, never above the first heading of the rows it moves among. Near the top or bottom edge of the list the list SHALL scroll, faster nearer the edge. Where the row may move into another section (`native-list-move`), the upper half of that section's heading, or the whole of a folded heading, SHALL light up instead of a line and SHALL take the row last in that section. The release SHALL drop the row where the line or the lit heading shows; a release without a move SHALL open the row's menu, and a hold from the screen reader SHALL open it at once.

In the Inbox or a project sorted by something other than manual order, a row dropped into another section SHALL move to that section and the list SHALL keep its sort, as the web list's drop on a section heading does; a drop within the row's own section SHALL switch the list to manual order, as the web list's drop between rows does. The drop SHALL be written as before, one step with Undo; offline it is stored as operations and synced with the next sync, and it converges through the op log.

#### Scenario: Scroll to a place off screen
- **WHEN** the person holds a row near the top of a long project and moves the finger to the bottom edge of the list
- **THEN** the list scrolls while the finger stays there, the line follows the rows under the finger, and the release puts the task where the line shows

#### Scenario: Drop on a folded section's heading
- **WHEN** the person drags a project's task onto the heading of the folded section "Later"
- **THEN** the heading lights up, and on release the task moves to Later, last, with "Moved to Later" and Undo

#### Scenario: Keep the priority sort
- **WHEN** a project is sorted by Priority and the person drags a task into another section
- **THEN** the task moves to that section and the project stays sorted by Priority

#### Scenario: A hold without a move
- **WHEN** the person holds a row and lifts the finger without moving it
- **THEN** the row's menu opens, and nothing is written
