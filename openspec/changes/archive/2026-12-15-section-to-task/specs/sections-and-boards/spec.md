## ADDED Requirements

### Requirement: Turn an empty section into a task
The section menu, in the list heading, on the board column and in the command palette, SHALL offer "Turn into task" while the section has no open task, and SHALL NOT offer it otherwise. Choosing it SHALL create a task titled with the section's name in the section's project, or in the Inbox for an Inbox section, with no section, and SHALL delete the section, as one step that a single Undo reverses. A section that has an open task when the action runs SHALL be left unchanged. The action works offline and converges like a section delete and a task create.

#### Scenario: A section added by mistake
- **WHEN** the user adds the section "Call the plumber" at the bottom of the Inbox and chooses "Turn into task" in its menu
- **THEN** the section is gone and the Inbox has the task "Call the plumber" with no section

#### Scenario: Undo
- **WHEN** the user chooses Undo on the "Turned into a task" toast
- **THEN** the section "Call the plumber" is back and the task is gone

#### Scenario: Not for a section with tasks
- **WHEN** the section "Doing" holds an open task
- **THEN** its menu does not offer "Turn into task"
