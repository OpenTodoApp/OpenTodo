# Habits Delta: Habit series in the weekly review

## ADDED Requirements

### Requirement: Weekly review task lists exclude habit series
The weekly review's Inbox, Look back (overdue), Look ahead, and Someday task lists SHALL exclude habit series (`habit: true`). An overdue build habit and an avoidance habit SHALL NOT appear as overdue tasks in the weekly review. Plain overdue tasks SHALL still appear, and habits remain in the review's Habits section.

#### Scenario: Overdue habits are not review rows
- **WHEN** the weekly review runs with an overdue build habit, an avoidance habit, and a plain overdue task
- **THEN** Look back lists only the plain task

#### Scenario: A plain overdue task still appears
- **WHEN** the weekly review runs with a plain overdue task
- **THEN** it is a Look back row as before
