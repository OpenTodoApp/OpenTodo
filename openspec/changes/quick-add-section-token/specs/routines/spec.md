# Spec Delta

## ADDED Requirements

### Requirement: Sections in Create tasks
A Create tasks step SHALL read `/Section` and `/Project/Section` in each line with the quick-add grammar, using the step's project as the current project. A bare `/Section` SHALL resolve in that project; without a step project it SHALL resolve only when unique in the account. A line `#Project` or `/Project/Section` SHALL still move that line's task to the named project and section, as a `#project` token does today. A section not in the step's project SHALL stay in the line's title. A section token on a line that creates a subtask SHALL stay in the title, because subtasks follow their parent's section. The task, its project and its section SHALL be written through the op log like any other Create tasks write; a device run applies them at once, works offline and converges per field like every task create. A section created by the user is not part of a routine run.

#### Scenario: Step project scopes a bare section
- **WHEN** a Create tasks step in project "Home" reads the line `File the receipts /Backlog` and Home has a Backlog section
- **THEN** the task is created in Home's Backlog with the title `File the receipts`

#### Scenario: A qualified section moves the task
- **WHEN** a Create tasks step in "Home" reads the line `File the receipts /Work/Doing`
- **THEN** the task is created in Work's Doing, as a `#Work` token would move it

#### Scenario: No step project
- **WHEN** a Create tasks step without a project reads `/Backlog` and exactly one live section in the account is named Backlog
- **THEN** the task goes to that section's project and Backlog

#### Scenario: A section outside the step project
- **WHEN** a Create tasks step in "Home" reads `/Backlog` and Home has no Backlog
- **THEN** `/Backlog` stays in the title and the task stays in Home

#### Scenario: Subtask line
- **WHEN** a Create tasks step creates subtasks of a parent task and a line has `/Backlog`
- **THEN** the token stays in the subtask's title and no section is written

#### Scenario: Offline device run
- **WHEN** a device runs a routine with a Create tasks line `/Backlog` while offline
- **THEN** the task and its section appear at once and upload together on the next sync
