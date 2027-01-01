## ADDED Requirements

### Requirement: Task templates in More
While the user's Task templates switch is on (`task-templates` "Task templates switch"), the More group, its menu and the phone drawer SHALL show **Task templates** after the place of Routines, opening the Task templates page, with no count. While it is off, the row SHALL NOT be shown. The row follows the preference the device holds, so it works offline; it writes nothing, so there is nothing to converge.

#### Scenario: Off by default
- **WHEN** a user who never changed the switch opens More
- **THEN** it lists what it listed before Task templates existed

#### Scenario: Turned on
- **WHEN** the user turns Task templates on, on the laptop, and the phone syncs
- **THEN** More on both lists Task templates after Routines, and choosing it opens the page
