## MODIFIED Requirements

### Requirement: Revealed row actions
On a fine pointer from 768 px wide, a row SHALL hold four actions at its right edge, shown while the pointer is over the row or keyboard focus is on one of the actions themselves, as one small floating cluster on the popover surface over the row's end, at every row width: over the end of the property column of a one-line row, and over the end of the title's first line of a narrower row, which keeps no room for them. Focus on the row's open control alone SHALL NOT show them, so moving the cursor with `j`, `k` or a click never covers the row's title. The actions are: Edit, which opens the inline editor on that row as `F2` does ("Inline title editing", "Edit and Open details from a row"), on a row the user may change in a list that offers inline editing, and in its place on any other row Show details, which shows the task's details under the row as → does (Hide details while they are shown, see "Expanded rows"); Schedule, which opens the task panel's When popover anchored to the row, on its Do on tab, whose other tabs (Start, Deadline, Repeat, Reminders, and Sector while time sectors apply) set the rest of the task's dates and its repeat rule without opening the task; Priority, which opens the same priority choice as `1` to `4`; and More, which opens the row menu as `.` does. The actions SHALL be real buttons at all times, reachable by Tab from the row's open control and back with Shift+Tab, named with their key in their tooltips, with targets of at least 24 by 24 CSS pixels and 8 px apart (WCAG 2.2 2.5.8), and SHALL never be obscured by the sticky page header, the selection bar or a toast when focused (WCAG 2.2 2.4.11). `j` and `k` SHALL keep moving focus from open control to open control, skipping the actions. Revealing the actions SHALL NOT change the row's height, move the title or the properties, or hide the counts or the properties from assistive technology. On coarse pointers and below 768 px the actions SHALL NOT be rendered; the row menu stays reachable by `.`, the Menu key, and the selection bar's Actions after a long press ticks the row (`bulk-actions` "One ticked task on touch"); the details are shown by the row's disclosure button on a coarse pointer from 768 px, and by → at every width (see "Expanded rows"). Every action writes through the same path as its keyboard equivalent, so it works offline and converges per field. A viewer's row SHALL offer Show details only.

#### Scenario: Reveal on hover
- **WHEN** the pointer enters a row with two comments on a 1280 px screen
- **THEN** Edit, Schedule, Priority and More appear in a floating cluster at the row's right edge, the "2" beside the title stays, and the title does not move

#### Scenario: Edit from the row
- **WHEN** the user points at "Call the plumber" in a project on a 1280 px screen and activates Edit
- **THEN** the row's title becomes the inline editor with the caret at its end and the Date, Priority, Labels and Project bar under it, exactly as `F2` on that row would, and the task does not open

#### Scenario: A list without the inline editor
- **WHEN** the pointer enters a row of a saved view on a 1280 px screen
- **THEN** Show details, Schedule, Priority and More appear, and → still shows the details

#### Scenario: Reveal on focus
- **WHEN** the user presses `j` to focus a row's open control and then Tab
- **THEN** after `j` no action is shown and the whole title is visible; after Tab focus is on Edit and the four actions are visible, Tab moves on to Schedule, Priority and More, Shift+Tab returns to the open control and hides them, and `j` from the open control skips them

#### Scenario: The cursor beside the docked task
- **WHEN** the Inbox at 1280 px docks the task under the cursor and the user moves the cursor with `j` to a row whose title takes two lines
- **THEN** no action covers that row's title while the pointer is elsewhere

#### Scenario: Schedule from the row
- **WHEN** the user activates Schedule on a row and picks Tomorrow
- **THEN** the task is due tomorrow, the row re-sorts or stays as the view requires, and a toast offers Undo, exactly as Tomorrow in the task panel's When popover would

#### Scenario: Repeat from the row
- **WHEN** the user activates Schedule on a row due Thursday, chooses the Repeat tab and picks Every week on Thursday
- **THEN** the task repeats every Thursday, its due date is unchanged, the task does not open, and a toast offers Undo

#### Scenario: Priority from the row
- **WHEN** the user activates Priority and chooses P1 while offline
- **THEN** the checkbox ring turns P1 at once and the change reaches other devices after the next sync

#### Scenario: Touch screen
- **WHEN** a row is shown on a coarse pointer at 1024 px
- **THEN** no action buttons are rendered, the counts stay, and a long press selects the row so its actions are in the phone bar (bulk-actions "Select with a pointer or on touch")

#### Scenario: Focus not obscured
- **WHEN** the focused More button of the last visible row sits under where a toast appears, and a toast appears
- **THEN** the list scrolls or the toast is placed so that the whole button stays visible

#### Scenario: Viewer of a shared project
- **WHEN** the user is a viewer and hovers a row
- **THEN** only Show details appears, because the row has no edits to offer

#### Scenario: Reveal on a narrow row
- **WHEN** the pointer enters a two-line row of a list 30 rem wide on a 1100 px screen
- **THEN** the cluster appears over the end of the title's first line, the title does not move or rewrap, and the row's height does not change

#### Scenario: Hover over the docked task's row
- **WHEN** the Inbox at 1440 px shows "Pay rent" beside the list and the pointer moves over its row
- **THEN** the row's actions appear as on any other row, and they hide again when the pointer leaves (GitHub issue #3724)
