# Spec Delta

## ADDED Requirements

### Requirement: People space
While People is on, the sidebar's space switch SHALL offer **People** after the other spaces that are on. The space SHALL list All people and, under Pinned, the pinned people with how many tasks are open with each. Opening a person SHALL show the People space. The phone drawer SHALL offer the same. While People is off, a device that stored the space SHALL show Tasks. The space SHALL work offline; the chosen space stays on the device, and nothing about it converges or syncs.

#### Scenario: Turning People on
- **WHEN** a user turns People on
- **THEN** the space switch offers People, and choosing it opens All people

#### Scenario: A stored space that is off
- **WHEN** a device last showed People and People was turned off on another device
- **THEN** after syncing it shows the Tasks space
