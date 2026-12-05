## ADDED Requirements

### Requirement: Sections in the Inbox
The Inbox SHALL have sections of its own, which are the person's, with the empty project id. They SHALL be created, renamed, styled, reordered, folded and deleted as a project's sections are, from "+ Add section" under the Inbox's list and from a section heading's menu; they SHALL have no flow choice and no board. An Inbox section SHALL live in the person's own scope, like an Inbox task, and SHALL never be shared. With Group by Section (the Inbox's default), the Inbox SHALL list "No section" first and then its sections by position, each with its own add row; a task SHALL be in an Inbox section while it is in the Inbox and names that section. A task that leaves the Inbox (a project, a date) SHALL keep its section reference in the data and be shown without it elsewhere, as for "Task section reference"; it SHALL show in that section again if it comes back to the Inbox. Deleting an Inbox section SHALL move its open tasks to "No section" of the Inbox. A section of a project SHALL NOT take an Inbox task, and an Inbox section SHALL NOT take a project's task.

#### Scenario: Group the Inbox
- **WHEN** the user adds the section "Work" to the Inbox and drags "Reply to Anna" into it
- **THEN** the Inbox shows "Buy stamps" under No section and "Reply to Anna" under Work, offline included, and the same on the person's other devices after sync

#### Scenario: Processed out of a section
- **WHEN** "Reply to Anna" in Work is moved to the project "Clients"
- **THEN** it is listed under No section in Clients and no longer in the Inbox

#### Scenario: No sections
- **WHEN** the Inbox has no sections
- **THEN** it lists its tasks exactly as before this change
