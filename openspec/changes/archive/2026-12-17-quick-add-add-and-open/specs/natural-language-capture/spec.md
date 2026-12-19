## ADDED Requirements

### Requirement: Add and open from quick add
In a list's quick add (the list's line and a section's add row) Ctrl+Enter, or ⌘+Enter on a Mac, SHALL add the task exactly as Enter does (the view's defaults, the add position, an `o` anchor) and then open it: in the side panel on a page that keeps one, otherwise as its page. No note about where the task went SHALL follow. The key SHALL work from the quick-add notes field too, and in the command bar's Add mode, which keeps Shift+Enter as well. Enter SHALL keep adding and leave the box ready for the next task. The task is written with the same create op as Enter, offline included.

#### Scenario: Add and open from a project
- **WHEN** the user is in the project House with the side panel, types `Paint the fence tomorrow` in its quick add and presses Ctrl+Enter
- **THEN** the task `Paint the fence` is created in House, due tomorrow, and opens in the side panel, and the quick add is empty

#### Scenario: From the notes
- **WHEN** the user types `Book the hotel`, presses Shift+Enter, writes `near the station` in the notes and presses ⌘+Enter
- **THEN** the task is created with those notes and opens

#### Scenario: Enter still stays
- **WHEN** the user types `Call Ana` in a list's quick add and presses Enter
- **THEN** the task is created and the box is ready for the next task, with no task opened
