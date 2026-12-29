## ADDED Requirements

### Requirement: Empty values in the condition builder
In the Filter view's builder, a condition whose field can be empty SHALL offer that as its first value, as the Assignee condition offers Unassigned. The Project, Section and Label pickers SHALL start with "No project", "No section" and "No labels". Due date, Deadline and Start date SHALL start their When list with "No due date", "No deadline" and "No start date", without a comparison. Each SHALL write the keyword the State list writes, and a query holding it SHALL open in that condition. The State list SHALL keep them. The builder SHALL work offline as before.

#### Scenario: No project from the Project condition
- **WHEN** the user adds a Project condition and picks "No project", the first entry of the project picker
- **THEN** the query gains `no project`, and editing that condition opens the Project condition with "No project" chosen

#### Scenario: No due date from the Due date condition
- **WHEN** the user adds a Due date condition and chooses "No due date" under When
- **THEN** the comparison is hidden and the query gains `no date`
