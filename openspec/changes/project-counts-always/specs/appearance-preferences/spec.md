## ADDED Requirements

### Requirement: Project counts always visible
Every project row in the sidebar tree SHALL show its open-task count at rest, including `0`, on both fine and coarse pointers. The count SHALL remain visible when the pointer leaves the row and SHALL be surfaced to assistive technology as part of the row's name.

#### Scenario: Empty project
- **WHEN** a project has no open tasks and the pointer is not over its row
- **THEN** the project row shows `0` and its accessible name includes `0 open tasks`.

#### Scenario: Menu beside the count
- **WHEN** the pointer is over a project row and its menu button appears
- **THEN** the shared mark and count shift left and stay clear of the menu button, with no overlap at any row width.
