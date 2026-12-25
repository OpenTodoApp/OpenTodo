## RENAMED Requirements

- FROM: `### Requirement: A target habit is never late`
- TO: `### Requirement: A habit is never late`

## MODIFIED Requirements

### Requirement: A habit is never late
A habit SHALL never read as late or overdue, wherever late tasks are named: the Today briefing, the widgets' Today list and its overdue count, and the agent tools (`overdue` on a task, `today_summary`). A scheduled day without a check-in is missed, as the Habits screen, the strip and the month grid show it, and a target habit's series date names the occurrence a check-in completes, not a missed day. `today_summary` SHALL list a habit whose series date is before today under `due_today`; a habit measured over periods (a target per week or month) SHALL be listed there while its current period's target is open, and left out once the target is met. The rule SHALL be read from the device's or server's local rows, work offline and give the same answer after sync.

#### Scenario: Target met
- **WHEN** Gym, 2 times a week, stands on Friday 11 December and was checked in on Monday 7 and Sunday 13 December
- **THEN** on 13 December the briefing names nothing late, and `today_summary` lists Gym neither as overdue nor as due today

#### Scenario: Target still open
- **WHEN** Gym, 2 times a week, stands on Tuesday 13 October and holds one check-in that week
- **THEN** on Thursday 15 October `today_summary` lists Gym under `due_today`, not `overdue`, and the widget shows it without an earlier date

#### Scenario: Missed yesterday
- **WHEN** Drink water, 8 glasses every day, reached 6 glasses on 14 October and is still due that day, and Call the bank was due 14 October too
- **THEN** on 15 October the briefing says Call the bank is a day late and does not count Drink water, the widget shows Drink water without an earlier date, and `today_summary` lists Drink water under `due_today` and Call the bank under `overdue`
