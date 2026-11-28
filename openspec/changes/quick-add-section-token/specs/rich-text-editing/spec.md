# Spec Delta

## ADDED Requirements

### Requirement: Sections in note check-list tasks
When a check-list line in a project note or a standalone note is made a task (Make tasks) or a habit (Make habits), its quick-add line SHALL resolve `/Section` and `/Project/Section` with the note's project as the current project. A bare section SHALL resolve only in the note's project; without a note project it SHALL resolve only when unique or qualified. A qualified section MAY move that task to another project. A line that becomes a subtask SHALL keep the token in its title, because subtasks follow their parent's section. The task, its section and its project SHALL be written in the same batch as the note and the other tasks, apply locally at once, work offline and converge per field like any note-to-task command. A section the line names but the note's project does not have SHALL stay in the title.

#### Scenario: Make tasks in a project note
- **WHEN** a project note in Home has the check-list line `File the receipts /Backlog`, Home has a Backlog section, and the user chooses Make tasks
- **THEN** the task is in Home's Backlog, the line becomes a link to it, and one Undo takes back the task and the note change

#### Scenario: A standalone note without a project
- **WHEN** a standalone note without a project has the line `File the receipts /Home/Backlog`
- **THEN** the task is in Home's Backlog, in Home's workspace

#### Scenario: A subtask line
- **WHEN** the command makes the check-list lines subtasks of a task and a line has `/Backlog`
- **THEN** the subtask's title keeps `/Backlog` and no section is written

#### Scenario: A section not in the note's project
- **WHEN** a project note in Home has `/Backlog`, Home has no Backlog, and another project does
- **THEN** the token stays in the task title and the task stays in Home

#### Scenario: Offline
- **WHEN** a device makes the tasks from a note offline with a section token
- **THEN** the task, its section and the note change appear at once and upload together on the next sync

#### Scenario: Make habits
- **WHEN** Make habits reads a line with `/Backlog` in a project note and Home has Backlog
- **THEN** the habit is in Home's Backlog
