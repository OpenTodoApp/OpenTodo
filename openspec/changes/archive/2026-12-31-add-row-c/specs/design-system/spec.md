## MODIFIED Requirements

### Requirement: Quick add field surface
The quick add in its `line` presentation SHALL draw its field as a bar on the surface token with a clear default border, the popover radius and a soft lift, and, while its input has focus, an edge mixed toward the accent with a faint accent halo (the field's focus indicator, at least 3:1 against the page). Its lead SHALL be a filled accent `+`, 20 px, the size of a task's circle. In a list's sticky row and in the quick add panel the bar SHALL be 44 px tall with 12 px around the `+` on the left, top and bottom, SHALL reach just past the list's edge so the `+` is centred on the tasks' circles and the text starts where the titles start, and SHALL keep one line of room under it at all times, so focusing, typing and chips never move the list. Every button in the row SHALL show a focus ring when reached by keyboard. All colours SHALL come from tokens, so the bar follows the light, dark and system themes; in the high-contrast presentation the default border SHALL remain. The list pages' sticky quick add row SHALL have no divider under it and SHALL keep an opaque page surface behind the bar, so rows scrolling under it never show through. The read-only quick add of a viewer SHALL use the same bar, dimmed, with its note beneath. The presentation SHALL change nothing about parsing, suggestions, dictation, paste-to-tasks or shortcuts. The command bar and the phone sheet presentations SHALL be unchanged. The surface is device interface state: it writes no op and behaves the same offline and on every device.

#### Scenario: The field is recognisable in dark mode
- **WHEN** the Today view is shown in the dark theme
- **THEN** the quick add bar has a visible border and the filled `+`, and the contrast gate on the story passes

#### Scenario: Focus
- **WHEN** the user presses `q` to focus the field
- **THEN** the bar's edge turns toward the accent with a faint halo while the input has focus, and typing and chips behave exactly as before

#### Scenario: Lined up with the list
- **WHEN** Today is shown at 1280 px
- **THEN** the `+` is centred on the tasks' circles, the placeholder starts where the titles start, and the bar is 44 px tall

#### Scenario: Every line use matches
- **WHEN** the quick add appears on a project page, the Inbox catch in review and the first-run screen
- **THEN** each draws the same bar, and the palette and phone sheet look as they did

#### Scenario: High-contrast theme
- **WHEN** the high-contrast theme is on
- **THEN** the bar is bordered with the default border

#### Scenario: Sticky row over scrolling rows
- **WHEN** a long list is scrolled at 1280 px
- **THEN** the bar stays under the page header on an opaque surface with no divider, and no row shows through beside or behind it

#### Scenario: Viewer of a shared project
- **WHEN** a viewer opens a project they cannot edit
- **THEN** the disabled bar has the same shape, dimmed, with the read-only note under it
