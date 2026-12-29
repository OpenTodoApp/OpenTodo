# Spec Delta

## ADDED Requirements

### Requirement: Goals sidebar space
While `user_prefs.goals` is `on`, the sidebar's space switch SHALL include a **Goals** space (independent of whether Habits is on), reachable from the space switch, the command palette and a non-conflicting `g` shortcut. Selecting it SHALL show **Goals** and the user's open goals in the sidebar. While `user_prefs.goals` is off, the Goals space SHALL NOT appear.

#### Scenario: Goals space shown independently of Habits
- **WHEN** Goals is on and Habits is off
- **THEN** the sidebar space switch shows Goals (without Habits) and opens the Goals screen and active goals list

#### Scenario: Goals space hidden when off
- **WHEN** Goals is off
- **THEN** the sidebar space switch does not include Goals
