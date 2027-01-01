## ADDED Requirements

### Requirement: Turn a task into a project
A task the person may edit that has subtasks, outside a shared project and neither a repeating nor a habit task, SHALL offer **Turn into a project** in its menu. It SHALL create a project named as the task, below the task's project (at the top level from the Inbox, in the task's workspace), with the task's notes as its description; the task's subtasks SHALL become the project's top-level tasks, their own subtasks staying under them, without a section; the task SHALL go to the Trash. It SHALL be one step with Undo, written through the operation log.

#### Scenario: A trip becomes a project
- **WHEN** the task "Plan the trip" in Home has the subtask "Book the flights", which has "Pick the seats", and the person chooses Turn into a project
- **THEN** a project "Plan the trip" below Home holds "Book the flights" with "Pick the seats" under it, the task is in the Trash, and Undo puts it all back

#### Scenario: Not offered without subtasks
- **WHEN** a task has no subtasks, or is in a shared project
- **THEN** its menu has no Turn into a project
