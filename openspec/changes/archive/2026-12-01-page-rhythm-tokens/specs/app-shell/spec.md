## MODIFIED Requirements

### Requirement: Page template
Every view SHALL render a page header and, below it, its content, inside one inset content surface (precision-shell D1). There SHALL be two page heads:

- A **day page** (Today and Upcoming) SHALL have a top row with the sidebar toggle on the left and the page's actions on the right, then the title at the display step with its lead line (the date and the day's totals) beside it at the prose step, in the muted tone, then an optional briefing at the prose step: one or two sentences about the day.
- Every other page SHALL have a **compact header**, one 40 px row (the page row) under the room above the header: the sidebar toggle, then the title at the header title step (a colour dot or icon, or a breadcrumb, before it), then the lead line (the page's meta: totals, members and role, a count, a read-only note) in the muted tone at the metadata size beside the title, then at most two visible actions, an overflow menu for the rest and the Help action at the right.

A second header row MAY hold the page's view tabs or filter chips on the left and its view tools (filter, display, panel) on the right. The header SHALL stay visible while the content scrolls. Content SHALL use the full width of the content surface, with the same side padding on every page, so every page's title and first row start at the same horizontal position; a settings or form page keeps its fields at 42 rem from that left edge. A board or a timeline scrolls sideways inside the surface rather than widening it, and switching a project between list, board and timeline SHALL not move its title or actions.

Below 768 px the shell's bar SHALL carry the title of every page except a day page and show the lead line as its subtitle on one line, cut at the bar's edge, so a lead line that arrives with the data does not grow the bar; on a project the subtitle is plain text, and members and public links open from Share. A day page below 768 px SHALL keep its head in the page, under the bar: the title at the display step, the lead line and the briefing, scrolling with the list rather than staying on screen; the bar then carries no title (see "No desktop top bar").

When the panel opens as a column, the content surface SHALL narrow by the panel's width from its right side: no title or row SHALL move horizontally when the panel opens or closes. Nothing SHALL slide. This is presentation only, reads nothing from the server and behaves the same offline.

#### Scenario: Same left edge
- **WHEN** the user moves between Inbox, Today, Labels, Trash, the Filter view and a project on a 1280 px screen
- **THEN** the title and the first row start at the same horizontal position in all six, at the content surface's left edge plus the page padding

#### Scenario: A lead line under the title
- **WHEN** Today is opened on a 1280 px screen with 5 h 15 m planned and 40 m tracked
- **THEN** the top row holds the sidebar toggle and the page's actions, and "Today" is at the display step with "Wednesday 21 October · 5 h 15 m planned · 40 m tracked" beside it in the muted tone

#### Scenario: Centred on a wide screen
- **WHEN** Today is open with the panel closed on a 2560 px screen with the sidebar at its default width
- **THEN** nothing is centred: the rows span the content surface from its left padding to its right padding, and the header's actions end at the rows' right edge

#### Scenario: The panel docks
- **WHEN** Today is open on a 1920 px screen and the user opens a task
- **THEN** the panel is a 30 rem column at the right, the content surface narrows from its right side, and the title and every row keep their horizontal position within 1 px

#### Scenario: No room to move
- **WHEN** Today is open on a 1024 px screen and the user opens a task
- **THEN** the content surface narrows from its right side and the title does not move horizontally

#### Scenario: Opening and closing a task moves no row
- **WHEN** the user opens a task and closes it again on Today and on a project, at 1280, 1440 and 1920 px
- **THEN** the first row and the title are at the same horizontal position, within 1 px, before, while and after the panel is open

#### Scenario: Reduced motion
- **WHEN** the system asks for reduced motion and a task is opened on a 1920 px screen
- **THEN** the list does not move at all, and the panel appears without sliding in

#### Scenario: List, board and timeline keep the header still
- **WHEN** the user switches "Q4 launch" from List to Board to Timeline on a 1440 px screen
- **THEN** the project title and the List/Board/Timeline control stay at the same position in all three, and only the content below changes

#### Scenario: A project list fills its frame
- **WHEN** a project is shown as a list on a 1440 px screen with the panel closed
- **THEN** its rows span the content surface from its left padding, the title starts at the same place as on the board, and the header's actions end at the rows' right edge

#### Scenario: Wide board inside the frame
- **WHEN** a board has eight columns on a 1280 px screen
- **THEN** the board scrolls sideways inside the content surface and the header keeps its width and position

#### Scenario: Actions in the header
- **WHEN** a project has Share, Rename, Move, Archive, Activity and History actions
- **THEN** the header shows the List/Board control and Share, and the remaining actions are in the overflow menu

#### Scenario: Phone bar carries the lead line
- **WHEN** a project with 4 open tasks is open on a 390 px screen
- **THEN** the shell's bar shows the project's name with its lead line under it as its subtitle, and the page shows no second title

#### Scenario: The day head on a phone
- **WHEN** Today is open on a 390×844 screen with a two-sentence briefing
- **THEN** the bar shows the menu button and the page's actions only, "Today" is in the page at the display step with the date line beside or under it and the briefing below, there is one level-one heading, and scrolling the list moves the head up with it while the bar stays

#### Scenario: Long lead line on a phone
- **WHEN** a shared project with a public link opens at 360 px and "2 · owner · Public" is wider than the space beside the title
- **THEN** the subtitle stays one line, cut at the bar's edge with its full text reachable, and the bar keeps its height

#### Scenario: Header as wide as its list
- **WHEN** the Inbox is open on a 1920 px screen with the panel closed
- **THEN** the list spans the content surface, and the header's last action ends at the list's right edge within 2 px

#### Scenario: One project frame for every layout
- **WHEN** a project with three sections is switched from List to Board on a 1920 px screen
- **THEN** the List/Board/Timeline control does not move, and the board and the list end at the same right edge as the header's actions

#### Scenario: Compact header on a tool page
- **WHEN** a project, the Inbox or Settings is open on a 1440 px screen
- **THEN** the header is one 40 px row, 8 px below the content surface's top edge: the sidebar toggle, the title at 14 px with its dot or icon, the lead line beside it, then the actions, the overflow menu and Help at the right

## ADDED Requirements

### Requirement: One page rhythm
Every page SHALL follow one rhythm, defined once as spacing tokens and applied by the page template, so no view sets its own page padding: the side gutter (16 px below 768 px, 24 px from 768 px), the room above the header (8 px), the compact header row (40 px), and the room between the header and the content (12 px; a day page's head ends 16 px above the content, since it has no hairline). The room above the header SHALL belong to the sticky header, so a page that scrolls under it shows no content above it. A page with a navigation pane (Settings from 1024 px) SHALL start its pane's controls and its page column at the same gutter. The safe areas stay with the shell: the content surface keeps its distance from the window and the notch, and the gutter is measured inside it. This is presentation only: it reads nothing from the server and behaves the same offline.

#### Scenario: The same place on every page
- **WHEN** the user moves between the Inbox, Today, Upcoming, Calendar, Plan, Loop, Next, Statistics, Locations, Notes and Settings on a 1280 px screen
- **THEN** the sidebar toggle is 20 px from the content surface's left edge and 12 px from its top on every page, every first row starts at the surface's left edge plus 24 px, and every title starts right after the sidebar toggle, or after the back button, icon or breadcrumb that leads it

#### Scenario: A list is not lower than other pages
- **WHEN** the Inbox and Labels are open on a 1280 px screen
- **THEN** both headers start at the top of the content surface, with the same 8 px above their 40 px row, and the quick add or first row starts 12 px under the header's hairline

#### Scenario: Scrolling under the header
- **WHEN** a long Inbox is scrolled on a 1280 px screen
- **THEN** the header stays at the top of the content surface with its 8 px above the row, and no row shows above it

#### Scenario: A phone keeps its gutter
- **WHEN** any page is open on a 390 px screen
- **THEN** its content starts 16 px from the screen's edge inside the safe area, as before
