## MODIFIED Requirements

### Requirement: Project layout
A device SHALL default new projects to the **Board** layout when the app first boots on it. Choosing **List**, **Board**, **Timeline** or **Calendar** SHALL be remembered per device and project and SHALL win over the device default; an unknown stored value follows the device default.

#### Scenario: First open of a project
- **WHEN** the user opens a project that has no stored layout on this device
- **THEN** the project shows its sections as a board.

#### Scenario: Choosing List
- **WHEN** the user switches the project to List and reloads
- **THEN** the project still opens as a list on this device.
