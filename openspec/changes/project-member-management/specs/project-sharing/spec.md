## ADDED Requirements

### Requirement: Project member management tools
The MCP server SHALL offer `add_project_members`, `update_project_members` and `remove_project_members` to agent tokens with writes enabled. Each SHALL accept a project id and a batch of 1 to 50 people named by account id, email or exact registered name (or objects with `user_id`, `email` or `name`) and a project role (`viewer`, `editor` or `admin`). Each SHALL return one result per person with success or failure, without rolling back successful people when another fails. Adding SHALL add registered accounts directly without an invitation; changing a role SHALL use the existing role rules; removing SHALL accept `me` to leave and `subprojects` to also remove the person's direct grants on sub-projects. The tools SHALL require the project's owner or admin role for changes to others, SHALL allow an admin only viewers and editors, SHALL refuse to remove or demote the owner (`owner_must_transfer` or `forbidden`), and SHALL never be offered to dedicated agent accounts.

#### Scenario: Batch add three accounts
- **WHEN** an owner calls `add_project_members` once with three account ids and role `editor`
- **THEN** all three are members with role `editor`, and the result lists one success per person

#### Scenario: Batch role change
- **WHEN** an owner calls `update_project_members` once with three account ids and role `viewer`
- **THEN** all three roles become `viewer`, readable back with `list_members`

#### Scenario: Batch remove with a failing person
- **WHEN** an owner calls `remove_project_members` with two members and one unknown reference
- **THEN** the two members are removed and the result has one failure for the unknown reference

#### Scenario: Last owner protection
- **WHEN** an owner calls `remove_project_members` or `update_project_members` naming themselves
- **THEN** the call fails with `owner_must_transfer` or `forbidden` and the owner keeps the owner role

### Requirement: Members on the agent REST allow list
An `agent` token SHALL be accepted on `POST /api/v1/projects/{id}/members`, `PATCH /api/v1/projects/{id}/members/{userId}` and `DELETE /api/v1/projects/{id}/members/{userId}` while the assistant write switches are on. These routes SHALL translate to the member tools, enforce the caller's project role, and answer with the same membership view or removal status as the session routes. Non-admin or non-owner callers SHALL receive 403 `forbidden` and no membership SHALL change.

#### Scenario: Agent token adds a member through REST
- **WHEN** a project owner's agent token sends `{userId, role}` to the members route
- **THEN** the account becomes a member and the response is the fresh membership view

#### Scenario: Viewer agent token is refused
- **WHEN** a viewer's agent token calls any of the three member routes
- **THEN** the response is 403 `forbidden` and nothing changes

### Requirement: Batch member actions in the interface
The project Share dialog and the workspace Members settings SHALL allow selecting several manageable members at once and removing them or changing their role in one action. After the action the list SHALL refresh from the server at once. The invite controls SHALL keep their existing multi-select picker. Members the caller cannot manage and the signed-in account SHALL not be selectable.

#### Scenario: Remove selected members
- **WHEN** an owner selects two members in the Share dialog and chooses Remove
- **THEN** the client removes both through the member routes and the list no longer shows them

#### Scenario: Change role of selected members
- **WHEN** an owner selects two members and chooses a new role
- **THEN** the client changes both roles and the refreshed list shows the new role
