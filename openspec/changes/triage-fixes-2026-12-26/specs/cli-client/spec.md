## MODIFIED Requirements

### Requirement: Today limit and logged wins in the CLI
While the user's Today limit is on, `ot today` SHALL print the tasks in the slots, then a "Waiting for a slot" heading with the waiting tasks in fill order (OpenSpec `today-closed-list`); the heading SHALL carry the number of waiting tasks and, when some are due today with a time or have a deadline today, the soonest of them whose time has not passed with its time (or, when every one has passed, "time passed: <title>, <time>" for one and "<n> past their time" for more), followed by those tasks soonest first with their time and "(time passed)" on those whose time is before now (OpenSpec `today-waiting-time-sensitive`, `today-waiting-time-passed`). `--all` SHALL print every task without the heading, and `--json` SHALL carry `waiting_for_slot` on each task, `time_sensitive` on each waiting task and `time_passed` on each time-sensitive waiting task. `ot add --done <title>` SHALL create the task already completed now by the user, in one request, refusing `--repeat` and `--remind` with a usage error. With an agent token, which may not create a task already completed, it SHALL create the task open and complete it in a second request (with an idempotency key K, the second request sends K.done), and the printed task SHALL be the completed one.

#### Scenario: Waiting section
- **WHEN** the limit is 2 and Today has three tasks
- **THEN** `ot today` prints two tasks, then "Waiting for a slot" and the third

#### Scenario: Time-sensitive waiting tasks
- **WHEN** it is 12:00, the limit is 1 and "Send the form" at 16:00 and "Call the school" at 09:00 wait with two other tasks
- **THEN** `ot today` prints "Waiting for a slot · 4 — next: Send the form, 16:00", the two lines 09:00 (with "(time passed)") then 16:00, then the waiting tasks in fill order, and `--json` has `time_sensitive: true` on those two and `time_passed` true on the 09:00 task and false on the 16:00 one

#### Scenario: Every time passed
- **WHEN** it is 12:00, the limit is 1 and the waiting tasks are "Call the school" at 09:00 and "Send the form" at 11:30
- **THEN** the heading reads "Waiting for a slot · 2 — 2 past their time"

#### Scenario: Log a win from the terminal
- **WHEN** the user runs `ot add --done "Fixed the printer"`
- **THEN** the task is created completed, and `ot list --completed` shows it under today

#### Scenario: Win that repeats
- **WHEN** the user runs `ot add --done "Stretch" --repeat "every day"`
- **THEN** the command exits with a usage error and creates nothing

#### Scenario: Win logged with an agent token
- **WHEN** an assistant with a writable agent token runs `ot add --done "Logged by the agent" --json`
- **THEN** the task is created and then completed, the printed task has its completion time, and no request is refused

### Requirement: List tasks
`ot list` SHALL print open tasks sorted like the web views, with `--inbox` (the Inbox tasks of OpenSpec `project-organization`: no project and not scheduled), `--today` (due today or earlier, overdue first), `--upcoming`, `--project <name-or-id>`, `--completed` and `--all` filters, plus `--limit`. `--project` SHALL combine with `--completed` (that project's completed tasks, most recent first) or with `--all` (its open and completed tasks); `--limit` SHALL count after the filters. Human output SHALL show an id prefix, priority, due date and time, project and title; dates SHALL be evaluated in the local time zone. Aliases `ot today`, `ot inbox` and `ot upcoming` SHALL exist.

#### Scenario: Today view
- **WHEN** the user runs `ot today` with one overdue and one task due today
- **THEN** both are listed with the overdue task first and its date marked as overdue

#### Scenario: Unknown project
- **WHEN** `--project` names no existing project
- **THEN** the command exits with code 2 and lists the available project names

#### Scenario: Inbox leaves out planned tasks
- **WHEN** the user has two tasks without a project, one undated and one due Friday, and runs `ot inbox`
- **THEN** only the undated task is printed

#### Scenario: A project's completed tasks
- **WHEN** the user runs `ot list --project Work --completed --limit 5`
- **THEN** the five most recently completed tasks of Work are printed, most recent first
