# Spec Delta

## MODIFIED Requirements

### Requirement: Reusable list mode
A project SHALL be markable as a reusable list through its synced `reusable` field, from a "Reusable list" switch in the "Reusable list…" step of the project menu (named for what it sets, menus-one-order) (an anchored step of the menu, never a modal dialog), off by default. Editors, admins and the owner of a shared project SHALL be able to change it; viewers SHALL see the mode and SHALL NOT change it. The mode SHALL be written as an ordinary project operation, applied locally first so it works offline, and SHALL converge by last-writer-wins on every member's devices. Turning it off SHALL write nothing to the project's tasks.

#### Scenario: Turn on offline
- **WHEN** the owner of "Groceries" turns on Reusable list while offline
- **THEN** the list switches to the reusable presentation at once, and every member's devices show it after the owner's device and theirs sync

#### Scenario: Concurrent changes
- **WHEN** one member turns the mode on and another, offline, renames the project, and both sync
- **THEN** every device shows the renamed project in reusable mode

#### Scenario: Viewer
- **WHEN** a viewer opens the "Reusable list…" step of a reusable shared project's menu
- **THEN** the switch is shown on and disabled, and no operation can be queued
