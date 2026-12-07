## ADDED Requirements

### Requirement: Today view and task intents over the bridge
Over bridge version 2 the web app SHALL provide a `today` view that lists exactly what the phone Today lists, each row with the details, tone, priority, badges, actions and accessible name the phone row has, the tiles, the cards and the menu, computed from the device's local data. It SHALL accept the task intents complete, uncomplete, reschedule (one task or a group, to the phone's choices or a date), set priority, move to a project, delete, reorder within a section where the phone allows it and undo, and SHALL apply each through the same operations as the phone's action, with its undo entry and message. A task that no longer exists SHALL be refused with `not-found`. While an encrypted account is locked, the view SHALL carry counts only and intents SHALL be refused with `locked`. Offline, intents are stored as operations and synced with the next sync, converging through the op log.

#### Scenario: Same content
- **WHEN** the seeded test day is open in the web Today and the `today` view is computed at the same moment
- **THEN** both list the same tasks in the same groups and order, with the same details

#### Scenario: Deleted elsewhere
- **WHEN** the shell sends complete for a task another device deleted and the phone synced
- **THEN** the answer is `not-found`, and the next view no longer lists the task

#### Scenario: Locked
- **WHEN** the account is locked and the shell sends complete
- **THEN** the answer is `locked`, and nothing changes
