# Habits Delta: Habit series in Close the Day

## ADDED Requirements

### Requirement: Close the Day excludes habit series
Close the Day SHALL exclude habit series (`habit: true`) from its unfinished (carry-over) list and from its planned count. An overdue build habit and an avoidance habit SHALL NOT appear as overdue tasks in Close the Day. Plain overdue tasks SHALL still appear.

#### Scenario: Overdue habits are not carry-over rows
- **WHEN** Close the Day runs with an overdue build habit, an avoidance habit, and a plain overdue task
- **THEN** only the plain task is an unfinished row and `planned` counts it plus today's completions

#### Scenario: A plain overdue task is still carried over
- **WHEN** Close the Day runs with a plain overdue task
- **THEN** it is an unfinished row with its usual carry-over decisions
