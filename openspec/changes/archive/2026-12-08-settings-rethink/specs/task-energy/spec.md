# Spec Delta

## MODIFIED Requirements

### Requirement: Energy levels switch
Settings › General › Features SHALL have an **Energy levels** row with a switch, stored as the synced additive preference `user_prefs.energy` (`on`; empty or unknown reads as off and is not rewritten), off by default in every mode. While it is off, the task page, the docked panel and the row menu SHALL NOT offer Energy, and quick add SHALL NOT parse or suggest the energy token. A task that has an energy SHALL still show it where set, with a way to clear it, whatever the switch, and the filter terms SHALL work whatever the switch. The preference SHALL be written offline and converge by last-writer-wins.

#### Scenario: Simple lists see nothing new
- **WHEN** a user in Lists only mode, who never turned the switch on, opens a task's Add menu and types `Call ~low` in quick add
- **THEN** the menu offers no Energy, and the task is titled `Call ~low` with no energy

#### Scenario: Turned on follows the account
- **WHEN** the user turns Energy levels on on the laptop, then opens the phone after sync
- **THEN** the phone's task page offers Energy in its Add menu

#### Scenario: Value set elsewhere stays visible
- **WHEN** the switch is off and a collaborator sets a shared task to Deep
- **THEN** the task shows Deep in its facts and its row, and the user can clear it
