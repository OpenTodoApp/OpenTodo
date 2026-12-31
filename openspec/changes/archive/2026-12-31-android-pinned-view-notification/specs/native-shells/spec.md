## ADDED Requirements

### Requirement: Pin an Android task list in the notification shade

Android SHALL let a person pin one list on this device. Today, Upcoming, Inbox, a project and a saved list view SHALL use the web engine’s existing widget rows and counts, including offline. Tapping a task SHALL open it. Completing a task SHALL use the existing offline widget queue and converge via the web engine on reconnect. A stale action SHALL have no effect. The notification SHALL be silent, restore on reboot or upgrade, clear on sign-out and disclose no task, project or saved-view content when locked.

#### Scenario: Pin and switch

- **WHEN** someone chooses a list from its menu, the notification settings or the Quick Settings tile and allows notifications
- **THEN** one notification shows that list and its open count, shows at most five rows when expanded and can be changed or switched off

#### Scenario: Complete an upcoming occurrence offline

- **WHEN** the person checks a supported dated occurrence with no connection
- **THEN** that occurrence leaves the notification and the corresponding widget together, and reconnecting sends the original completion with its date

#### Scenario: A late action

- **WHEN** the person switches lists, the task leaves the selected list, the publication locks or the account changes before a completion arrives
- **THEN** the old action cannot complete a task

#### Scenario: Private content

- **WHEN** Android requests the public version or the local account locks
- **THEN** no list-specific names, task details or completion controls are included

#### Scenario: Access ends

- **WHEN** the user signs out or changes server
- **THEN** the local pin is forgotten and no previous account’s notification can return after reboot

#### Scenario: Same project name in two workspaces

- **WHEN** two published projects have the same name and their workspace names are available
- **THEN** the chooser and confirmation distinguish the projects by workspace and opening a selection follows its project ID
