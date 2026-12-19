## ADDED Requirements

### Requirement: Move to a new project
The task menu's "Move to project" picker, for one task or for the ticked tasks, SHALL offer "Create “<name>”" while the typed text matches no project exactly. Choosing it SHALL create a top-level project with that name in the current workspace and move every task into it as one step with Undo, without a review, since the project is new and shared with nobody. Undo SHALL remove the project and put each task back where it was. It works offline and converges like a project create and a task move.

#### Scenario: A project that does not exist yet
- **WHEN** the user opens "Move to project" on two ticked Inbox tasks, types "Moving house" and chooses "Create “Moving house”"
- **THEN** the project "Moving house" exists, both tasks are in it, and the toast reads "Moved to Moving house" with Undo

#### Scenario: Undo
- **WHEN** the user chooses Undo on that toast
- **THEN** the project is gone and both tasks are back in the Inbox

#### Scenario: An existing name
- **WHEN** the typed text is exactly the name of a project
- **THEN** the picker offers that project and no "Create" choice
