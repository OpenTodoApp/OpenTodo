## ADDED Requirements

### Requirement: Replay dated widget actions safely

A widget action SHALL survive background interruption, preserve its original date and apply once on retry. Older-server streaks SHALL use the scheduled days of the habit.

#### Scenario: Check in before midnight

- **WHEN** the worker resumes after midnight
- **THEN** the check-in is applied to its original day
