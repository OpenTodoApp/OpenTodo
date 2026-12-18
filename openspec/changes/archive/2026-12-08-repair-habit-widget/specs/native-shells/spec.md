## ADDED Requirements

### Requirement: Replay dated widget actions safely

A widget action SHALL survive background interruption, preserve its original date and apply once on retry. A retry SHALL use the same amount target published by the engine.

#### Scenario: Check in before midnight

- **WHEN** the worker resumes after midnight
- **THEN** the check-in is applied to its original day
