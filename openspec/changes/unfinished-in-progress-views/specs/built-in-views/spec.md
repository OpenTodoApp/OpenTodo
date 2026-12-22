## ADDED Requirements

### Requirement: Unfinished and In Progress
The sidebar SHALL offer **Unfinished** and **In Progress** beside **Completed**. **Unfinished** SHALL list open tasks whose required completion date (`deadline`) is earlier than the viewer's today. **In Progress** SHALL list every other open task, including tasks with no deadline. **Completed** SHALL keep listing tasks with a completion time. The three sets SHALL be disjoint and SHALL cover every visible task.

#### Scenario: Deadline passed
- **WHEN** an open task has a deadline before today
- **THEN** it appears under **Unfinished** and not under **In Progress**.

#### Scenario: No deadline
- **WHEN** an open task has no deadline
- **THEN** it appears under **In Progress**.
