## ADDED Requirements

### Requirement: Delete a focused section heading from the keyboard
When a section heading is focused by someone who may edit the section, pressing Delete or Backspace outside a text field SHALL open the same confirmation as the heading menu's "Delete section…", naming the section and the open tasks that move to "No section", with focus on Cancel; it SHALL NOT move the selected task to the Trash. Confirming SHALL delete the section as the menu does, with Undo; Cancel and Escape SHALL change nothing. A viewer's heading SHALL answer neither key. The menu's "Delete section…" SHALL show the key, and the shortcut SHALL be listed in the `?` keyboard help. The deletion is the existing local write, so it works offline and converges like a deletion from the menu.

#### Scenario: Delete asks first
- **WHEN** the heading of "Doing", which has 2 open tasks, has focus and the user presses Delete
- **THEN** the "Delete section “Doing”?" confirmation opens and says its 2 open tasks move to "No section", and nothing is deleted yet

#### Scenario: Confirm and undo
- **WHEN** the user confirms with "Delete section" and then chooses Undo in the toast
- **THEN** the section is deleted, its tasks are under "No section", and Undo brings the section back with its tasks

#### Scenario: A viewer
- **WHEN** a viewer of a shared project presses Delete on a section heading
- **THEN** nothing happens
