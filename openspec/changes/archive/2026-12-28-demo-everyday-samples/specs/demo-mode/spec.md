## MODIFIED Requirements

### Requirement: Seeded demo data
Each new sandbox SHALL be seeded with projects, sections, a sub-project, labels, recurring tasks, subtasks, comments, a project shared with the sandbox's own demo collaborator, saved views, a dashboard, reminders, completed and trashed items, notes, habits with kept days, a routine, tracked time, and sample people with People switched on. Every write SHALL go through the op log with server ops and due dates SHALL be relative to the day the sandbox is created.

#### Scenario: Data goes through the op log
- **WHEN** a sandbox has been seeded
- **THEN** every stored field is backed by an op with the same value and clock

#### Scenario: Own copy
- **WHEN** two visitors each start a sandbox
- **THEN** each sees a complete set of sample data and edits in one never appear in the other

#### Scenario: Fresh dates
- **WHEN** a sandbox is created on any day
- **THEN** tasks due today, overdue and upcoming exist relative to that day

#### Scenario: Every feature has something to show
- **WHEN** a visitor opens Notes, Habits, Routines or People in a new sandbox
- **THEN** each shows sample content, a habit has a streak running up to yesterday, and tracked time shows on sample tasks
