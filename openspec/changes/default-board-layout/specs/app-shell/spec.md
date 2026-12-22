## MODIFIED Requirements

### Requirement: Project layout
A project SHALL open in the **Board** layout on a device that has not stored a layout choice for it. Choosing **List**, **Board**, **Timeline** or **Calendar** SHALL be remembered per device and project; a stored or unknown value other than a known layout SHALL read as **Board**.

#### Scenario: First open of a project
- **WHEN** the user opens a project that has no stored layout on this device
- **THEN** the project shows its sections as a board.

#### Scenario: Choosing List
- **WHEN** the user switches the project to List and reloads
- **THEN** the project still opens as a list on this device.
