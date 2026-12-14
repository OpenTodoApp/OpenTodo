## ADDED Requirements

### Requirement: A target habit is never late
A habit measured over periods (a target per week or month) SHALL never read as late or overdue, wherever late tasks are named: the Today briefing, the widgets' Today list and its overdue count, and the agent tools (`overdue` on a task, `today_summary`). Its series date names the occurrence a check-in completes, not a missed day. `today_summary` SHALL list such a habit under `due_today` while its current period's target is open, and leave it out once the target is met. The rule SHALL be read from the device's or server's local rows, work offline and give the same answer after sync.

#### Scenario: Target met
- **WHEN** Gym, 2 times a week, stands on Friday 11 December and was checked in on Monday 7 and Sunday 13 December
- **THEN** on 13 December the briefing names nothing late, and `today_summary` lists Gym neither as overdue nor as due today

#### Scenario: Target still open
- **WHEN** Gym, 2 times a week, stands on Tuesday 13 October and holds one check-in that week
- **THEN** on Thursday 15 October `today_summary` lists Gym under `due_today`, not `overdue`, and the widget shows it without an earlier date
