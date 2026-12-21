## MODIFIED Requirements

### Requirement: Moving projects and tasks between workspaces
The owner of a project SHALL move it to another of their workspaces from the project's menu ("Move to workspace…"), which SHALL write one `workspace_id` operation on the project, and for a sub-project also `parent_id` null so it becomes a top-level project of the target (a sub-project follows its root's workspace); its sections, fields and tasks follow without any operation, and labels on its tasks are re-matched by name to labels of the target workspace (a label with that name is reused, otherwise created there) as one batch with Undo. For a shared project only the owner may write `workspace_id`; the server SHALL refuse it from admins and editors. A task without a project SHALL be moved by choosing another workspace's "No project" or project in its project picker, which lists every workspace's projects grouped by workspace with the current workspace first. Move to project in a task's Actions menu (right-click, touch hold, the row's More button, `.` and the selection bar) SHALL list the same projects, grouped the same way, for one task or several: a project of another workspace SHALL be reviewed and moved to as any project, and another workspace's "No project" SHALL move the tasks to that workspace's Inbox at once as one batch with Undo, changing only their workspace (a task leaves its project or its parent) and keeping their dates. Moves work offline and converge like any operation.

#### Scenario: Move a project
- **WHEN** the owner moves "Garden" with 12 tasks carrying "errand" from "Personal" to "Family", which has no "errand" label
- **THEN** Garden and its 12 tasks appear in Family, an "errand" label exists in Family and the 12 tasks carry it, Personal's "errand" is unchanged, and Undo puts everything back

#### Scenario: Move a sub-project
- **WHEN** the owner moves "Acme", a sub-project of "Clients" in Personal, with its own sub-project "Launch", to "Work"
- **THEN** Acme leaves Clients and becomes a top-level project of Work, Launch and their tasks go with it, Clients stays in Personal, and Undo puts Acme back under Clients

#### Scenario: Admin cannot move a shared project
- **WHEN** an admin of a shared project submits a `workspace_id` operation for it
- **THEN** the operation is refused with reason `forbidden` and the project stays where it was for everyone

#### Scenario: Move an Inbox task
- **WHEN** the user opens the project picker on a task in Personal's Inbox and picks "No project" under "Work"
- **THEN** the task's `workspace_id` becomes Work's id, it leaves Personal's Inbox and appears in Work's Inbox, offline too

#### Scenario: Move ticked tasks to another workspace's Inbox
- **WHEN** the user ticks two tasks in Personal, one in the Inbox with a date and one in "Home", opens their Actions menu, chooses Move to project and picks "No project" under "Work"
- **THEN** both tasks leave Personal and appear in Work without a project, the dated one keeps its date, the toast says "Moved to Work", and Undo puts both back, offline too

#### Scenario: One workspace
- **WHEN** the account has one workspace and the user opens Move to project from a task's menu
- **THEN** the list shows "No project" and the projects with no workspace headings

#### Scenario: Move offline
- **WHEN** the device is offline and the user moves a project to another workspace
- **THEN** the sidebar reflects the move at once and the operations are uploaded when the network returns
