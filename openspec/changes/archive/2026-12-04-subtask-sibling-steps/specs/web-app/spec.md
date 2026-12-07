## ADDED Requirements

### Requirement: Stepping through a subtask's siblings
A subtask's task page that is not part of the list it was opened from SHALL show its place among its parent's subtasks ("1 / 3") and step to the previous and next of them with the up and down arrows and with k and j, in the order the parent lists them, each step replacing the page so Back returns to the parent. The arrow at either end SHALL be disabled. A subtask the list holds SHALL keep stepping through the list, and a subtask without siblings SHALL show no arrows.

#### Scenario: Through the siblings
- **WHEN** the user opens "Gather numbers" from the page of "Draft the budget", which has two subtasks, and presses j
- **THEN** the page shows "Check last year" at 2 / 2, and Back returns to "Draft the budget"
