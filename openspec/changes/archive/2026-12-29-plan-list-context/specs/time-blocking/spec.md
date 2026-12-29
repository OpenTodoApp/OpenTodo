## ADDED Requirements

### Requirement: Where a task to plan comes from
Each task in the planning list SHALL show, under its title and muted, where it comes from: its project, with the projects above it ("Homelab › Backups"), unless the chosen source is that one project; then its parent task, unless the parent is shown just above it. A task with neither SHALL show nothing more. It SHALL be derived from synced rows on the device, with no write.

#### Scenario: Two subtasks in the Inbox list
- **WHEN** "Set up OIDC" in the project "Homelab" has the undated subtasks "OpenTodo" and "SilverBullet" and the user plans from No date
- **THEN** each reads "Homelab › Set up OIDC" under its title

#### Scenario: Planning from the project itself
- **WHEN** the user plans from "Homelab", where "OpenTodo" is listed indented under "Set up OIDC"
- **THEN** "OpenTodo" shows nothing under its title
