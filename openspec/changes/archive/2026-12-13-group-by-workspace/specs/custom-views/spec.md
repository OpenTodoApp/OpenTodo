## ADDED Requirements

### Requirement: Group by workspace
A list view and the New view page SHALL offer **Workspace** under Group by when the account has more than one workspace, or when the view is already grouped by it. Grouped by workspace, each task SHALL be listed under the workspace it belongs to by the workspace rules (its project's workspace, else its parent task's, else its own), one group per workspace that holds a result, headed with the workspace's name and in the order the workspaces are listed; on the Board layout each group SHALL be a column. A drag between workspace groups SHALL change only the task's place in the view's own order, never its workspace. The grouping SHALL be stored as the view's `group_by` `workspace`, written as an operation that works offline and converges per field by last-writer-wins; a client that does not know it SHALL show the view grouped by project without rewriting it. `/api/v1/views` SHALL accept `"group_by":"workspace"` on create and patch with the same authentication and error rules as every other option.

#### Scenario: A view across two workspaces
- **WHEN** the user groups the view `(workspace: Home | workspace: Work) & no project & open` by Workspace
- **THEN** the results show a "Home" group and a "Work" group, each holding that workspace's tasks without a project

#### Scenario: One workspace
- **WHEN** the account has one workspace and the user opens a view's display panel
- **THEN** Group by does not offer Workspace

#### Scenario: Through the API
- **WHEN** a client patches a view with `"group_by":"workspace"` with a valid session
- **THEN** the response is 200 with `group_by` `workspace`, and an unknown value such as `"colour"` is still refused with 400 `invalid_input`
