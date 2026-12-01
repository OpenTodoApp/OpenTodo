## ADDED Requirements

### Requirement: Sidebar toggle on the sidebar's edge
From 1024 px the sidebar SHALL have one toggle on the boundary between the sidebar and the page, level with the sidebar's header row (centred on the boundary beside the expanded sidebar; beside the icon rail further toward the page, at least 8 px from the workspace picture): a round icon button of 24 px that collapses the sidebar to its icon rail and expands it again, names the action as its accessible name ("Hide sidebar" or "Show sidebar"), exposes the sidebar's state as expanded or collapsed, shows its shortcut `[` in its tooltip, points the way the sidebar goes and mirrors right to left. With a fine pointer it SHALL show while the pointer is over the sidebar, while it or the sidebar's drag edge has keyboard focus, and always while the sidebar is the icon rail; it SHALL stay in the Tab order and the accessibility tree while hidden. On a touch screen it SHALL always show, its circle SHALL stay 24 px, and its target SHALL be 44 px tall and at least 24 px wide, covering neither Search, the workspace picture nor the page header's first control. While the sidebar is folded to its rail for a docked panel, the toggle SHALL open it as `[` does. No page header SHALL show a sidebar toggle, and the rail's footer SHALL have no Expand control. Below 1024 px there is no toggle (the sidebar does not collapse there, and below 768 px it is a drawer).

#### Scenario: Collapse from the edge
- **WHEN** the user on a 1440 px screen with a mouse points at the sidebar and clicks the round button on its edge
- **THEN** the sidebar becomes the icon rail, the content surface widens, and the button stays on the rail's edge, named "Show sidebar" and shown as collapsed

#### Scenario: Out of the way at rest
- **WHEN** the pointer is over the page and the sidebar is expanded
- **THEN** the toggle is not shown, and pointing at the sidebar shows it without moving anything

#### Scenario: Keyboard
- **WHEN** a keyboard user tabs past the sidebar's drag edge
- **THEN** focus reaches the toggle, which shows with its focus ring and its tooltip "Hide sidebar · [", and Enter collapses the sidebar

#### Scenario: Same place on every page
- **WHEN** the user moves from Today to a project and to Settings → General
- **THEN** the toggle stays at the same place on the sidebar's edge, and each page header starts with its own title or path

#### Scenario: Touch
- **WHEN** the sidebar is shown on a 1180×820 touch screen, expanded and then as the rail
- **THEN** the toggle is shown without hovering as a 24 px circle, its target is 44 px tall and at least 24 px wide, and a tap on Search, on the rail's workspace picture or on the page header's first control reaches that control, not the toggle

#### Scenario: Right to left
- **WHEN** the interface is in Arabic and the sidebar is expanded
- **THEN** the toggle is on the sidebar's left edge and its chevron points right, toward the sidebar's edge

#### Scenario: No toggle on a tablet
- **WHEN** the window is 900 px wide
- **THEN** neither the sidebar's edge nor any page header shows a sidebar toggle

### Requirement: The sidebar keeps its width between spaces
The sidebar's rows and the space switch SHALL keep their size and place when the user switches between the Tasks and Notes spaces, whether or not one space's content needs a scrollbar: where scrollbars take room, the expanded sidebar SHALL keep that room in both spaces, and the icon rail SHALL draw no scrollbar and keep scrolling. The switch's two options SHALL be equal halves of the row in every language; a label longer than its half SHALL be cut in its half with its full name still announced, never widening its half.

#### Scenario: Switch spaces with scrollbars shown
- **WHEN** a user on Windows with twenty projects switches from Tasks to Notes and back on a 1280 px screen
- **THEN** the switch's two halves keep the same width and position, and the rows above the groups do not move

#### Scenario: A long translation
- **WHEN** the interface is in German ("Aufgaben" and "Notizen")
- **THEN** the switch's two halves are equally wide in both spaces

## MODIFIED Requirements

### Requirement: Resizable sidebar
From 1024 px the sidebar SHALL be resizable by dragging its edge between 15 rem and 22.5 rem, remembered per device, and SHALL be collapsible to icons with the sidebar toggle on the sidebar's edge and the shortcut `[`.

#### Scenario: Collapse to icons
- **WHEN** the user presses `[` outside a text field on a desktop
- **THEN** the sidebar shows only icons with their names as tooltips, and the content column widens

### Requirement: Compact sidebar on a desktop
From 768 px the sidebar footer SHALL be one row: the account control (the person's avatar and name, truncated when the row is narrow) that opens the account menu, then, as icon buttons each with its name as tooltip and accessible name, the assistant launcher when the assistant is available and notifications; the sidebar toggle is on the sidebar's edge, not in the footer. The account menu SHALL offer Settings, Help, Something isn't working, and Keyboard shortcuts, the first, second and fourth with their registered shortcuts shown, and after a separator Sign out, which opens the same confirmation as Settings → Account. Something isn't working SHALL have no shortcut. Below 768 px the footer SHALL be the same row with touch-height targets. With a fine pointer, sidebar rows SHALL be 32 px high and group headings tighter; with a coarse pointer rows keep their touch height. The sidebar's scroller SHALL have a thin scrollbar in the theme's border colour, stronger while the pointer or focus is inside it, and SHALL fade its top or bottom edge only while content is hidden past that edge, leaving the scrollbar itself unfaded.

#### Scenario: Short desktop window
- **WHEN** a user with twelve projects opens the app in a 1280×600 window with a mouse
- **THEN** at least eight projects are visible in the sidebar without scrolling, the footer takes one row, and the bottom edge of the scroller fades while projects are hidden below it

#### Scenario: Footer names
- **WHEN** a screen reader user moves through the footer row on a desktop
- **THEN** each control announces its name (the person's name as the account menu button, Notifications with its unread count), and the account menu's items announce Settings, Help, Something isn't working, Keyboard shortcuts and Sign out, with the shortcuts of Settings, Help, Keyboard shortcuts and Sign out as descriptions

#### Scenario: Help from the account menu
- **WHEN** the user opens the account menu and chooses Help, then later presses `g` then `?` from the Inbox
- **THEN** the Help page opens both times, the account control is marked current while Help, Settings or Import is open, and the page header's Help action and the command palette's "Open Help" still open it too

#### Scenario: Something isn't working from the account menu
- **WHEN** the user opens the account menu and chooses Something isn't working
- **THEN** the feedback dialog opens and the footer stays one row

#### Scenario: Sign out from the sidebar
- **WHEN** the user chooses Sign out in the account menu
- **THEN** the "Sign out of this device?" confirmation opens with focus on Cancel, Escape returns focus to the account control, and confirming proceeds exactly as from Settings → Account

#### Scenario: Narrow sidebar
- **WHEN** the sidebar is at its minimum width of 15 rem and the account name is "Alexandra Konstantinopoulou"
- **THEN** the name truncates with an ellipsis, every icon button of the row stays visible and at least 32 × 32 px, and nothing wraps to a second row

#### Scenario: Touch keeps its targets
- **WHEN** the sidebar is shown on a 768 px touch screen
- **THEN** More is the inline group, rows keep their touch height, project counts are visible without hovering, the footer is one row, and every control in the sidebar is at least 44 × 44 px

## REMOVED Requirements

### Requirement: Sidebar toggle in the header
**Reason**: The toggle moves to the sidebar's edge ("Sidebar toggle on the sidebar's edge"), where it belongs and takes no slot in every page header.
**Migration**: None. `[` works as before; the toggle is on the boundary between the sidebar and the page.
