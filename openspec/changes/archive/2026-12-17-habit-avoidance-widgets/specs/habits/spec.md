# Habits Delta: Avoidance habits in widgets

## ADDED Requirements

### Requirement: Avoidance habits in native widgets
Native widget publications (`publishToday` via `widgetTasks`) SHALL exclude every task with `habit_mode: "avoid"` from the Today, Upcoming, Calendar, Project, and Inbox widget lists and their counts. Build habits SHALL remain in widgets exactly as before. The exclusion SHALL apply before overdue/count computation, so an avoidance habit never contributes to a widget's overdue count.

#### Scenario: An overdue-anchored avoidance habit does not appear in the Today widget
- **WHEN** an avoidance habit's series is due `2026-12-14` and today is `2026-12-17`
- **THEN** the published Today widget contains no row for that habit, its `count` does not include it, and its `overdue` count does not include it

#### Scenario: A build habit still appears in the Today widget
- **WHEN** a build habit is due today
- **THEN** the published Today widget lists it with its title, time, and priority as before
