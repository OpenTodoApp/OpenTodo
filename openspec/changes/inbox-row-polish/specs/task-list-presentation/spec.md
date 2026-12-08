## MODIFIED Requirements

### Requirement: Revealed row actions
On a fine pointer from 768 px wide, a row SHALL hold four actions at its right edge, shown while the pointer is over the row or keyboard focus is on one of the actions themselves, as one small floating cluster on the popover surface over the row's end, at every row width: over the end of the property column of a one-line row, and over the end of the title's first line of a narrower row, which keeps no room for them. Focus on the row's open control alone SHALL NOT show them, so moving the cursor with `j`, `k` or a click never covers the row's title. The actions are: Edit, which opens the inline editor on that row as `F2` does ("Inline title editing", "Edit and Open details from a row"), on a row the user may change in a list that offers inline editing, and in its place on any other row Show details, which shows the task's details under the row as → does (Hide details while they are shown, see "Expanded rows"); Schedule, which opens the same Do on popover as `s` anchored to the row; Priority, which opens the same priority choice as `1` to `4`; and More, which opens the row menu as `.` does. The actions SHALL be real buttons at all times, reachable by Tab from the row's open control and back with Shift+Tab, named with their key in their tooltips, with targets of at least 24 by 24 CSS pixels and 8 px apart (WCAG 2.2 2.5.8), and SHALL never be obscured by the sticky page header, the selection bar or a toast when focused (WCAG 2.2 2.4.11). `j` and `k` SHALL keep moving focus from open control to open control, skipping the actions. Revealing the actions SHALL NOT change the row's height, move the title or the properties, or hide the counts or the properties from assistive technology. On coarse pointers and below 768 px the actions SHALL NOT be rendered; the row menu stays reachable by `.`, the Menu key, and the selection bar's Actions after a long press ticks the row (`bulk-actions` "One ticked task on touch"); the details are shown by the row's disclosure button on a coarse pointer from 768 px, and by → at every width (see "Expanded rows"). Every action writes through the same path as its keyboard equivalent, so it works offline and converges per field. A viewer's row SHALL offer Show details only.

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
- **THEN** the task is due tomorrow, the row re-sorts or stays as the view requires, and a toast offers Undo, exactly as `s` then Tomorrow would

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

### Requirement: Selected row indicator
The selected row SHALL be marked by a 2 px accent bar at its leading edge on the neutral selected-row surface, with no border or ring around the row. Hovering a row SHALL give it the neutral hover surface, lighter than the selected row's, and, on a fine pointer from 768 px, reveal the row actions (see "Revealed row actions") in the place of the trailing group; nothing else: no border, ring, shadow or size change, and the row's metadata line SHALL keep its colours while hovered. Hovering the selected row SHALL add nothing to its selection marks beyond the revealed actions. The indicator SHALL meet 3:1 non-text contrast against the list background in the light and dark themes, SHALL differ from hover and from ticked rows, and SHALL not change the row's size or the position of its content. Keyboard focus SHALL keep its focus outline, drawn as an inset ring on the row's own rounded edge rather than around the title or any part of the row, with 3:1 contrast against the selected and the plain row surface; focus from a pointer SHALL draw no ring.

#### Scenario: Selected and hovered rows differ
- **WHEN** one row is selected and the pointer hovers another
- **THEN** the selected row shows the leading accent bar on the selected-row surface, the hovered row only the lighter hover surface plus its revealed actions, and neither has a ring

#### Scenario: Contrast in dark mode
- **WHEN** the theme is dark and a row is selected
- **THEN** the leading bar has at least 3:1 contrast against the list background

#### Scenario: Hover over a two-line row
- **WHEN** the pointer moves over a row with a title and a metadata line on a 1280 px screen
- **THEN** the hover surface appears behind it and the actions appear at its right edge, nothing in the row moves or changes size, and the metadata keeps its colours

#### Scenario: Hover over the selected row
- **WHEN** the pointer moves over the selected row
- **THEN** the row keeps its bar and surface and shows only the revealed actions in addition

#### Scenario: Keyboard focus on the selected row
- **WHEN** the user moves the cursor with `j` to a row in the light and the dark theme
- **THEN** the row shows its bar and surface and one focus ring along its own edge, no box is drawn around its title, and the ring has at least 3:1 contrast against the row

#### Scenario: A click
- **WHEN** the user clicks a row's title with a mouse
- **THEN** the row is selected with its bar and surface and no focus ring

## ADDED Requirements

### Requirement: A web address in a row's title reads short
In a task row, each `http` or `https` address in the title SHALL show as its host without `www.`, then `/…/` and its last path segment cut at 24 characters with an ellipsis, or the host alone when it has no path. Query and fragment SHALL be left out. The row's tooltip SHALL hold the full title, its accessible name SHALL be the text it shows and its description the full title. The stored title, editors, task page and panel, search, the CLI and exports keep the full text, and nothing is written.

#### Scenario: A long address
- **WHEN** a task is titled "Read https://example.com/a/very/long/path/that/does/not/fit/segmentsegmentsegmentsegment?ref=x"
- **THEN** its row shows "Read example.com/…/segmentsegmentsegmentseg…" on one line, and hovering the title shows the full title

#### Scenario: Host only
- **WHEN** a task is titled "Check https://www.example.org"
- **THEN** its row shows "Check example.org"

#### Scenario: Editing shows the address
- **WHEN** the user opens the inline editor on that row
- **THEN** the field holds the full address, and saving without a change writes nothing

#### Scenario: Search finds the full text
- **WHEN** the user searches for "segmentsegment"
- **THEN** the task is found, as before this change

#### Scenario: Screen reader
- **WHEN** a screen reader user reaches the row
- **THEN** the row is announced with the text it shows and described with the full title
