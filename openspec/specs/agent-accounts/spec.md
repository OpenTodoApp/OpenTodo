# agent-accounts Specification

## Purpose
Lets a human user create and manage dedicated non-interactive agent accounts that authenticate only with `agent`-scoped API tokens, participate in shared projects as assignable members, and operate within a strict task-and-comment capability ceiling.

## Requirements

### Requirement: Human-owned agent accounts
A signed-in human user SHALL be able to create, rename, disable, reactivate, and delete their own agent accounts. An agent account SHALL have an id, a display name (1 to 60 characters), a single human owner, a creation time, and an optional disabled time. Agent accounts SHALL be server-side account state: never written to the op log, changed only with a connection, and delivered to devices through existing workspace and project member lists so offline pickers converge from the cached directory.

#### Scenario: Creating an agent account
- **WHEN** a signed-in human user creates an agent account named "Chore manager" via `POST /api/v1/agents`
- **THEN** the server creates the agent account owned by that user, records an audit event, and returns the agent account record with `kind: "agent"`

#### Scenario: Only the owner can manage an agent account
- **WHEN** a different human user attempts to rename, disable, or delete someone else's agent account
- **THEN** the server refuses with 404 `not_found` and changes nothing

#### Scenario: Disabling an agent account revokes active access
- **WHEN** the owner disables an agent account
- **THEN** all API tokens belonging to that agent account are immediately refused with 401 `unauthorized` until the owner reactivates it

#### Scenario: Deleting an agent account unassigns its tasks
- **WHEN** the owner deletes an agent account
- **THEN** the server removes its tokens and memberships and writes `assignee_id = null` ops (with device `server`) for tasks assigned to it, converging on all devices by last-writer-wins

#### Scenario: Deleting a human owner removes their agent accounts
- **WHEN** a human user account is deleted
- **THEN** every agent account owned by that user is deleted in the same transaction, along with its tokens and memberships

#### Scenario: Deactivating a human owner disables their agent accounts
- **WHEN** an admin deactivates a human user who owns agent accounts
- **THEN** in the same transaction every agent account owned by that user is disabled and its API tokens are deleted, so they are refused with 401 `unauthorized`, and no A2A delegation of those agents is sent; reactivating the owner does not re-enable them

### Requirement: Non-interactive authentication only
An agent account SHALL NOT sign in via password, passkey, OIDC, password reset, or browser session. It SHALL authenticate exclusively through `agent`-scoped API tokens minted by its human owner.

#### Scenario: Password login is refused for an agent account
- **WHEN** a client attempts to sign in with an agent account's identifier and any password
- **THEN** the server refuses with 401 `invalid_credentials` and creates no session

#### Scenario: Minting a token for an agent account
- **WHEN** the human owner calls `POST /api/v1/agents/{id}/tokens` with a token name and optional workspace list
- **THEN** the server returns a new `agent`-scoped API token bound to that agent account, and refuses any other scope with 400 `invalid_input`

#### Scenario: Agent account cannot mint or revoke its own tokens
- **WHEN** a request authenticated with an agent account's token calls any `/api/v1/agents` or token-management route
- **THEN** the server refuses with 403 `insufficient_scope`

### Requirement: Agent account management API routes
The server SHALL expose `/api/v1/agents` (list, create), `/api/v1/agents/{id}` (rename, delete, disable, reactivate), and `/api/v1/agents/{id}/tokens` (list, create, revoke). Every route SHALL require a human session or a `full`/`admin` token, refuse `read` and `agent` tokens with 403 `insufficient_scope`, and refuse mutations on demo instances with 403 `demo_restricted`.

#### Scenario: Unauthenticated request is refused
- **WHEN** an unauthenticated request calls `GET /api/v1/agents` or `POST /api/v1/agents`
- **THEN** the server responds with 401 `unauthorized`

#### Scenario: Invalid input on creation
- **WHEN** an authenticated human user calls `POST /api/v1/agents` with an empty name or a name longer than 60 characters
- **THEN** the server responds with 400 `invalid_input` naming `name`

### Requirement: Membership and assignment ceiling
An agent account SHALL be addable to workspaces and shared projects only with the `member` role and SHALL NOT hold `owner` or `admin` roles. Tasks in a shared project the agent belongs to SHALL be assignable to the agent account through the existing `assignee_id` op field, converging offline and across devices like any other assignment.

#### Scenario: Assigning a task to an agent member
- **WHEN** a member of a shared project assigns a task to an agent account that is a member of that project
- **THEN** the `assignee_id` op is accepted, synced to all devices, and displays the agent's name as the assignee

#### Scenario: Promoting an agent account to admin is refused
- **WHEN** a workspace or project owner attempts to grant an agent account the `admin` or `owner` role
- **THEN** the server refuses with 400 `invalid_input` and leaves the role unchanged

#### Scenario: The owner adds their agent to a project at once
- **WHEN** the owner of an agent account adds it by id (`POST /api/v1/projects/{id}/members` with `{userId, role}`) to a project they own or administer
- **THEN** the agent becomes a member at once, without an invitation, and `GET /api/v1/agents/{id}/projects` lists that project with its role; anyone else who names the agent, by its id or by its address, to a project or a workspace gets 404 `user_not_found`, in a created workspace too, even when the agent is in its directory or already shares a project with them

#### Scenario: Settings shows where an agent works
- **WHEN** the owner opens an agent account in Settings → AI → Agent accounts
- **THEN** a new token is shown in that panel, and the panel lists the owner's projects with a switch to add or remove the agent, and says when AI apps may not make changes, with a link to Connected apps

### Requirement: Task and comment capability ceiling
When authenticated as an agent account, MCP tools and agent REST routes SHALL allow reading and writing tasks and comments only in shared projects the agent belongs to (respecting the owner's and owner-human's write switches and `agent-project-exclusion`), and SHALL refuse project creation, project deletion, workspace creation, membership changes, and settings or credential routes.

#### Scenario: Agent writes a task or comment in its shared project
- **WHEN** an agent account calls a task or comment write tool on a shared project it belongs to while writes are enabled
- **THEN** the server applies the ops through the op log with device `agent:<token-id>` and author equal to the agent account's id

#### Scenario: Agent attempts to create a project
- **WHEN** an agent account calls `create_project` or `POST /api/v1/projects`
- **THEN** the server refuses with 403 `forbidden` (or matching MCP tool error) and writes no ops

#### Scenario: Project kept away from AI assistants stays hidden
- **WHEN** a shared project has "Keep away from AI assistants" enabled
- **THEN** an agent account that is a member of that project cannot see or write its tasks or comments, receiving `not_found`

### Requirement: Hosted tenant member limit
On a hosted multi-tenant server with a configured member limit, active (non-disabled) agent accounts SHALL count toward the tenant's member limit alongside active human accounts. Disabled agent accounts SHALL NOT count toward the limit.

#### Scenario: Creating an agent account at the member limit
- **WHEN** a hosted tenant is at its configured member limit and a human user calls `POST /api/v1/agents`
- **THEN** the server refuses with 403 `member_limit` and creates no account

#### Scenario: Self-hosted server has no member limit
- **WHEN** a self-hosted server has no member limit configured
- **THEN** creating agent accounts is not blocked by a member limit

### Requirement: Agent accounts settings UI
The web app SHALL let a signed-in human user view, create, rename, disable, reactivate, and delete their agent accounts and manage each agent's tokens and projects in Settings → AI → Agent accounts, and SHALL visually distinguish agent accounts from human accounts in member and assignee pickers.

#### Scenario: Offline behavior in Settings
- **WHEN** the user opens Settings → AI assistants while offline
- **THEN** agent management actions are disabled with an offline notice, while cached member and assignee pickers continue to display agent names offline
