## ADDED Requirements

### Requirement: Group by assignee
A list view and the New view page SHALL offer **Assignee** under Group by when at least one other person shares a project with the user, or when the view is already grouped by it. Grouped by assignee, each task SHALL be listed once: the user's own tasks first under "You", then one group per other person, headed with their name (else their email) in alphabetical order, then "Other" for tasks assigned to someone the membership cache no longer knows, then "Unassigned"; only groups that hold a result SHALL show. On the Board layout each group SHALL be a column. A drag between assignee groups SHALL change only the task's place in the view's own order, never its assignee. The grouping SHALL be stored as the view's `group_by` `assignee`, written as an operation that works offline and converges per field by last-writer-wins; a client that does not know it SHALL show the view grouped by project without rewriting it. `/api/v1/views` SHALL accept `"group_by":"assignee"` on create and patch with the same authentication and error rules as every other option.

#### Scenario: A shared view by assignee
- **WHEN** the user, who shares a project with Zoe, groups the view `open` by Assignee
- **THEN** the results show "You", "Zoe" and "Unassigned" groups in that order, each with its tasks

#### Scenario: Nobody to share with
- **WHEN** no project of the user is shared and the view is not grouped by Assignee
- **THEN** Group by does not offer Assignee

#### Scenario: Through the API
- **WHEN** a client patches a view with `"group_by":"assignee"` with a valid session
- **THEN** the response is 200 with `group_by` `assignee`, and an unknown value such as `"colour"` is still refused with 400 `invalid_input`
