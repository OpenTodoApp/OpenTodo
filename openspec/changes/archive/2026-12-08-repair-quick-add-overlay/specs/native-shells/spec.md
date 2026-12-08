## ADDED Requirements

### Requirement: Respect current overlay session

The overlay SHALL use the web engine’s authoritative session state and restore edited text when handing off to the main activity.

#### Scenario: Hand off a draft

- **WHEN** the overlay falls back after typing
- **THEN** the main activity receives the current draft
