## ADDED Requirements

### Requirement: Native screens on iPad
With Native screens on, the iOS app SHALL draw a native sidebar and the native set of the iPhone (Today, Inbox, Upcoming, a project in its List layout, a label and quick add) in a window of 600 pt or wider, laid out as the web app's tablet layout and the Android tablet are at the same width: from 600 pt the sidebar beside the content, and from 900 pt the sidebar, the list and the open task side by side. The sidebar SHALL list the same destinations, favourites, projects, labels and filters as the web sidebar, in the same order, with the same counts and folds. A task opened from a native list at 900 pt or wider SHALL show in a detail pane beside the list, which keeps its scroll and marks the open row. A hardware keyboard SHALL move through, open, complete and delete the rows of a native list with the arrow keys, Return, Space and Delete, and every other key SHALL reach the web app's shortcuts. Rotation, Split View and Stage Manager resizing SHALL keep the route, the open task and the list's scroll. The frame writes no data. Offline it works fully, and an encrypted account that is locked shows the sidebar's destinations and counts without project or label names.

#### Scenario: An iPad in landscape
- **WHEN** Native screens is on, the window is 1180 pt wide, and the person taps a task in the native Inbox
- **THEN** the sidebar, the Inbox and the task page are side by side, and the Inbox keeps its scroll with the task's row marked

#### Scenario: Narrow Split View
- **WHEN** the app shares the screen in a Split View that leaves it less than 600 pt wide
- **THEN** it shows the iPhone frame, and widening the split back past 900 pt shows the sidebar, the list and the open task again at the same scroll

#### Scenario: The keyboard
- **WHEN** a native Today has focus and the person presses Down twice, then Space, then `q`
- **THEN** the focus moves to the second row, that task completes with Undo, and quick add opens as the web shortcut does
