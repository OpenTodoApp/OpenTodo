## MODIFIED Requirements

### Requirement: Quick add field surface
The quick add in its `line` presentation SHALL draw its field on a filled surface that reads as an input in every theme: the sunken token as its fill, the control radius, compact padding and, while its input has focus, the focus border and ring (the pairing every input uses, so the indicator meets 3:1 non-text contrast). The fill, tints and ring SHALL come from tokens, so the field follows the light, dark and system themes. In the high-contrast presentation, where the surface and fill tokens are identical, the field SHALL be drawn with the default border instead. Below 768 px, the list pages' sticky quick add row SHALL have no divider under it and SHALL keep an opaque page surface behind the field, so rows scrolling under it never show through; from 768 px the list pages' quick add is the add bar at the bottom (OpenSpec `web-app`, "The add bar at the bottom"), on its own raised surface. The read-only quick add of a viewer SHALL use the same surface, dimmed, with its note beneath. The presentation SHALL change nothing about parsing, chips, suggestions, dictation, paste-to-tasks or shortcuts. The command bar and the phone sheet presentations SHALL be unchanged. The surface is device interface state: it writes no op and behaves the same offline and on every device.

#### Scenario: The field is recognisable in dark mode
- **WHEN** the Today view is shown in the dark theme
- **THEN** the quick add field has a fill distinct from the page surface, rounded corners and the `+` inside it, and the contrast gate on the story passes

#### Scenario: Focus
- **WHEN** the user presses `q` to focus the field
- **THEN** the field shows the solid focus border and the ring while the input has focus, and typing and chips behave exactly as before

#### Scenario: Every line use matches
- **WHEN** the quick add appears on a project page, the Inbox catch in review and the first-run screen
- **THEN** each draws the same filled field, and the palette and phone sheet look as they did

#### Scenario: High-contrast theme
- **WHEN** the high-contrast theme is on
- **THEN** the field is bordered with the default border, since the fill cannot differ from the page

#### Scenario: Sticky row over scrolling rows
- **WHEN** a long list is scrolled at 1280 px
- **THEN** the field stays at the bottom of the list's column on its own surface, and no row shows through behind it

#### Scenario: Viewer of a shared project
- **WHEN** a viewer opens a project they cannot edit
- **THEN** the disabled field has the same shape, dimmed, with the read-only note under it
