## ADDED Requirements

### Requirement: One key for the quick add popup
`Shift+Q` SHALL open the command bar in Add mode on every screen outside a text field and an open dialog, including list screens that have their own quick add, where `q` keeps focusing that quick add. The task SHALL take the screen's defaults as in "Add mode". A screen that binds `Shift+Q` itself (the Notes page's note from a template) SHALL keep it. The key SHALL be listed under Everywhere in Help → Keyboard shortcuts.

#### Scenario: From Today
- **WHEN** the user is on Today, outside a text field, and presses `Shift+Q`
- **THEN** the command bar opens in Add mode with focus in its field, and a task added there is due today

#### Scenario: Notes keep their key
- **WHEN** the user presses `Shift+Q` on the Notes page
- **THEN** a new note from a template starts, as before
