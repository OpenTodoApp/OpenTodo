## ADDED Requirements

### Requirement: A new name from the assignee field
While People is on, a name the user adds under a task's Assignee → Not in the app SHALL also be saved as a person with that name, and the task SHALL wait on that person (a `waiting` link), written together in one step of undo history and offline. While People is off, the task SHALL wait on the typed name only, as before.

#### Scenario: Somebody new
- **WHEN** People is on and the user types "Giulia" under Assignee and adds her
- **THEN** Giulia is in People with the task under Waiting on, and one Undo takes both the person and the wait back

#### Scenario: People off
- **WHEN** People is off and the user adds "Giulia" under Assignee
- **THEN** the task waits on "Giulia" and nobody is added to People
