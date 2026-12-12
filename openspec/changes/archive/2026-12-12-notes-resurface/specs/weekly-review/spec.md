## MODIFIED Requirements

### Requirement: Review steps
The weekly review SHALL offer eight steps in order, grouped into three phases. Each step SHALL show live data and whether it is done.

- **Get clear**
  - Get clear: the Inbox. Done when it is empty.
  - Mind sweep: always done.
  - Notes: the notes Resurface would bring back (notes-resurface "Resurface queue"), every due note not decided today, with Resurface's decisions. Done when none is due, or when Notes per day is Off.
- **Get current**
  - Look back: this week's completions and the overdue tasks. Done when nothing is overdue.
  - Waiting: the Waiting view's tasks. Always done.
  - Projects: the project walk. Done when no project in the walk is due for review ("Review interval per project") and none is without a next action.
  - Look ahead: the next seven days. Always done.
- **Get creative**
  - Someday: always done.

Steps SHALL be computed from local rows and work offline. A task captured during the review SHALL make Get clear not done again until it is processed.

#### Scenario: Inbox step
- **WHEN** the Inbox holds three open tasks
- **THEN** Get clear lists them with the usual row actions, shows "3 to process" and offers to open the Inbox; it reads as done once the three are moved, completed or trashed

#### Scenario: Overdue step
- **WHEN** two tasks are overdue
- **THEN** Look back shows this week's completed count and the two tasks; completing one with `c` or giving it a new date removes it from the step

#### Scenario: A capture during the sweep
- **WHEN** Get clear is done and the user adds "Call the dentist" in Mind sweep
- **THEN** the task is in the Inbox and Get clear shows "1 to process" again

#### Scenario: Waiting step
- **WHEN** two tasks are assigned to Ana and one is blocked
- **THEN** Waiting lists the three tasks grouped as the Waiting view groups them, and opening one shows its comments so the user can follow up

#### Scenario: Projects step with a monthly project
- **WHEN** every project was reviewed this week except "Car", which is reviewed every month and was last reviewed 12 days ago
- **THEN** the Projects step reads as done

#### Scenario: Notes step
- **WHEN** twelve notes are due and the person decided on five today in Resurface
- **THEN** the Notes step offers the seven others one at a time and reads as done once they are decided
