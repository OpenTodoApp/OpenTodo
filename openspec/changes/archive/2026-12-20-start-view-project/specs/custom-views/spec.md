## ADDED Requirements

### Requirement: Project start view
The start view choices in Settings SHALL include a Projects group listing the current workspace's projects that are neither deleted nor archived, in the sidebar's order with each sub-project indented under its parent. A project start view SHALL open that project when the app opens at its root, as every start view does; a deep link, a notification tap and a reload of another page SHALL keep their page. It SHALL be kept in local device state, never synced and never written as an operation. When the project is deleted or archived, the Inbox SHALL open with the notice that the start view was removed and the choice SHALL return to the Inbox. When the project belongs to another workspace than the current one, the Inbox SHALL open without a notice and the choice SHALL stay.

#### Scenario: Open on a project
- **WHEN** the user chooses the "Home" project as the start view on their laptop and opens the app again
- **THEN** "Home" opens first on the laptop, while the phone still opens on its own start view

#### Scenario: A deleted project falls back
- **WHEN** the start view project is deleted on another device and this device syncs and opens again
- **THEN** the Inbox opens with the notice, and Settings shows the Inbox as the start view

#### Scenario: Another workspace
- **WHEN** the start view is the "Sprint" project in Work and the app opens while Home is the current workspace
- **THEN** the Inbox opens with no notice, and the start view is still "Sprint"
