## MODIFIED Requirements

### Requirement: TickTick structure
A TickTick CSV backup SHALL be recognised despite the preamble before its header, whose quoted values may span several lines. Lists SHALL become projects with folders as parent projects, the board column name SHALL become the section, and checklist items SHALL become subtasks. Each checklist item SHALL become its own subtask, also when several items share a line of the file. Text of a checklist task that belongs to no item SHALL be the task's description. The items of a completed or abandoned task SHALL be imported completed, at the task's completion time. The import SHALL write these tasks through the operation log like every other import, so offline devices receive them on their next sync and converge.

#### Scenario: Checklist becomes subtasks
- **WHEN** a TickTick task is a checklist with three items, one checked
- **THEN** it is imported with three subtasks, one of them completed

#### Scenario: Description above a checklist
- **WHEN** a TickTick checklist task holds two lines of text and then four items on one line
- **THEN** it is imported with the two lines as its description and four subtasks

#### Scenario: Items of a completed checklist
- **WHEN** a completed TickTick task has a checklist with unchecked items
- **THEN** its subtasks are imported completed and none of them shows as open work

#### Scenario: Folder and list
- **WHEN** a list "Groceries" sits in the folder "Home"
- **THEN** the project "Groceries" is created as a sub-project of "Home"
