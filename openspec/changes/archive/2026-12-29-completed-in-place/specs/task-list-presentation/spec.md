## ADDED Requirements

### Requirement: Completed tasks kept in place
While a project's list layout shows completed tasks (Completed tasks: Show, not a reusable list, not the timeline), its Display options SHALL offer **Keep completed tasks in place** under Completed tasks, off by default, one personal synced choice per project (OpenSpec change `completed-everywhere`). When on, each completed task of the project SHALL be shown where an open task with the same parent, section and position would be, as a completed row (ticked, title struck through), with its subtasks under it; the list SHALL have no Completed group and no section SHALL offer its "n completed". The view's query and duration filters SHALL apply to completed tasks as to open ones. A sub-project open in place in that list SHALL show its own completed tasks in place too. Unticking a task SHALL reopen it where it is. The board, the timeline and reusable lists SHALL be unchanged. Only the choice is written: the list is the same offline, and follows the tasks as they sync and converge.

#### Scenario: A finished task and its steps
- **WHEN** both are chosen and the project holds the completed "Abrechnung 2025" with its completed subtasks "12/2025", "11/2025", "10/2025" and "09/2025" in that order, completed in another order, and the open "02/2026"
- **THEN** the list shows "Abrechnung 2025" struck through with its four subtasks under it in their order, then "02/2026", and no Completed group

#### Scenario: Off by default
- **WHEN** Completed tasks reads Show and nothing else was chosen
- **THEN** the completed tasks are in the Completed group at the end, newest first, as before

#### Scenario: A section
- **WHEN** both are chosen and the section "Garden" holds the open "Mow" and the completed "Weed"
- **THEN** "Weed" is shown in "Garden" after "Mow", and "Garden" shows no "n completed"

#### Scenario: A sub-project opened in place
- **WHEN** both are chosen in "Home" and the user opens its sub-project "Garden", which holds the open "Mow" and the completed "Weed"
- **THEN** Garden's block shows "Mow" then "Weed"

#### Scenario: Completed tasks hidden
- **WHEN** Keep completed tasks in place is on and the user chooses Completed tasks: Hide
- **THEN** the list shows open tasks only, and Display options no longer offers Keep completed tasks in place
