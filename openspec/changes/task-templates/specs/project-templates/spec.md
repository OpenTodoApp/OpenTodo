## MODIFIED Requirements

### Requirement: What a copy carries
A copy (a duplicate, or a project started from a template) SHALL contain the source's projects with note, colour and sub-projects, its sections, and its open tasks and open subtasks with every task field except assignee, under new ids and in the same relative order. A duplicated project SHALL keep its templates (`task-templates` "A task can be a template") as templates, with their completed subtasks; a template file SHALL leave templated tasks out, as the file format does not carry `template`. Otherwise completed tasks, occurrence records, deleted items, assignees, comments and reminders SHALL NOT be copied. Labels SHALL be matched by name ignoring case and created when missing.

#### Scenario: Open tasks and structure
- **WHEN** a project with sections "Before" and "During", a completed task, an open task with two subtasks (one completed) and a recurring task is duplicated
- **THEN** the copy has both sections, the open task with its one open subtask in the same section, and the recurring task with its rule, and no completed task

#### Scenario: Labels by name
- **WHEN** a template uses a label "errand" and the account has a label "Errand"
- **THEN** the created tasks carry the existing "Errand" label and no new label is created

#### Scenario: Shared source makes a personal copy
- **WHEN** an editor duplicates a shared project whose tasks are assigned to other members
- **THEN** the copy is an unshared project of the editor with no assignees, and the shared project is unchanged

#### Scenario: A project with a task template
- **WHEN** the project Home holds the template "House cleaning" and the user duplicates it offline, then saves it as a template file
- **THEN** the copy has "House cleaning" as a template, which converges like any copy, and the file does not contain it
