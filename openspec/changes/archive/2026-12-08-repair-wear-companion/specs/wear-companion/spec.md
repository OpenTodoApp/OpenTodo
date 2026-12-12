## ADDED Requirements

### Requirement: Deliver watch actions reliably

Disconnected submissions SHALL be retained until acknowledged. A habit check-in SHALL be applied by the standalone companion. Network work SHALL wait for connectivity and report rejected edits.

#### Scenario: Disconnected quick add

- **WHEN** the watch reconnects after submitting a task offline
- **THEN** the task is delivered with its original identifier

#### Scenario: Check a habit before the logical day starts

- **WHEN** a watch user checks a habit before their configured start of day
- **THEN** the phone applies the action to the previous calendar date even if delivery happens later

#### Scenario: A large publication arrives

- **WHEN** a phone publication exceeds the inline Data Layer size limit
- **THEN** the watch receives the complete snapshot on update or when reading the cached publication

#### Scenario: A server rejects one edit

- **WHEN** the server permanently rejects an edit from the watch
- **THEN** the phone records the rejection and continues processing subsequent actions in order

#### Scenario: An edit starts from a partial snapshot

- **WHEN** a watch user renames a task
- **THEN** the phone updates only its title, preserving its due date, labels, project and priority

#### Scenario: Choose a destination on the watch

- **WHEN** a user chooses a workspace Inbox or a project in the watch composer
- **THEN** the phone saves the new task using its selected destination identifier and the original task identifier
