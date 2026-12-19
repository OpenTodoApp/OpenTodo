## ADDED Requirements

### Requirement: Turn on a feature that is off
While the current workspace has a feature off, the palette SHALL offer "Turn on {feature}" for it, found by the feature's name, which opens Settings → Features where its switch is. While every feature is on, no such command SHALL be offered.

#### Scenario: Search for Habits on a new account
- **WHEN** a new account, which starts with Habits off, types "habits" in the palette
- **THEN** "Turn on Habits" is offered, and choosing it opens Settings → Features with the In this workspace switches

#### Scenario: Everything on
- **WHEN** every feature is on in the current workspace
- **THEN** no "Turn on" command is offered
