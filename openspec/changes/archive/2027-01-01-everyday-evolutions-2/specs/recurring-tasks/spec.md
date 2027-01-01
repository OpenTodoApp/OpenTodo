## ADDED Requirements

### Requirement: Skip from the row menu
The row menu of one open repeating task the user can edit SHALL offer Skip this occurrence beside Complete, doing what Shift+K does, with Undo. On a phone it SHALL be in the web row menu that More actions opens.

#### Scenario: Skip from a right-click
- **WHEN** the user right-clicks a task that repeats every day and chooses Skip this occurrence
- **THEN** the task moves to its next date without being completed

#### Scenario: Not repeating
- **WHEN** the user opens the row menu of a task that does not repeat
- **THEN** the menu has no Skip this occurrence

### Requirement: Count from the completion without typing
Under a rule that repeats every N days, weeks, months or years, the Repeat field SHALL show a checkbox, Count from the day it's completed, checked when the rule repeats after completion. Checking it SHALL store the same rule with "after completion"; clearing it SHALL store it without, each as one Undo entry. A rule of another kind, a habit and a completed task SHALL not show it.

#### Scenario: Every two weeks from completion
- **WHEN** a task repeats "every 2 weeks" and the user checks Count from the day it's completed
- **THEN** its rule reads "every 2 weeks after completion"
