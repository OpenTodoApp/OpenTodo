# Spec Delta: `agent-accounts`

## Purpose

Extends `agent-accounts` with opt-in per-workspace **All-Projects access** and opt-in **assigned projectless-task access** (`Settings → AI → Agent accounts → Manage`), project-level visibility and refusal (`Share project…`), immediate revocation, and end-to-end encryption A2A guards.

## ADDED Requirements

### Requirement: Per-workspace agent access settings
For each workspace an agent account's human owner belongs to, the server SHALL store two opt-in booleans (both `false` by default) and a per-project exclusion set (empty by default) as server-side access state (never written to the op log, changeable only with a network connection):
- **"Access all projects in this workspace"** (`Settings → AI → Agent accounts → Manage` → `Projects` section)
- **"Access tasks outside of Projects"** (`Settings → AI → Agent accounts → Manage` → `Tasks` section, with description *"Whether the agent can be assigned to tasks outside of projects, e.g. in Inbox, Upcoming."*)

Only the agent's human owner SHALL view or modify these settings via `Settings → AI → Agent accounts → Manage` or `/api/v1/agents/{id}/workspaces/{workspaceId}/access`.

#### Scenario: Defaults are off
- **WHEN** a user creates a new agent account
- **THEN** both "Access all projects in this workspace" and "Access tasks outside of Projects" are `false` for every workspace, and the agent sees only explicitly shared projects.

#### Scenario: Non-owner is refused
- **WHEN** another user (including a workspace `admin` or `owner`) calls `GET` or `PUT` on someone else's agent workspace-access route
- **THEN** the server refuses with `404 not_found` and changes nothing.

#### Scenario: Unauthenticated request
- **WHEN** an unauthenticated request calls `/api/v1/agents/{id}/workspaces/{workspaceId}/access`
- **THEN** the server responds with `401 unauthorized`.

#### Scenario: Invalid input
- **WHEN** an owner sends a malformed body to `PUT /api/v1/agents/{id}/workspaces/{workspaceId}/access`
- **THEN** the server responds with `400 invalid_input` and changes nothing.

---

### Requirement: All-Projects access and precedence
While **"Access all projects in this workspace"** is enabled for `(agent, workspace)`, the agent SHALL have `member` access (tasks and comments only) to every existing and newly created project in that workspace where:
1. The agent's owner holds the `owner` or `admin` role (including the owner's unshared projects in that workspace); AND
2. Neither the project nor any ancestor project has **"Keep away from AI assistants"** enabled; AND
3. The project is not excluded for that agent in `Settings → AI → Agent accounts → Manage` or `Share project…`.

Explicit `project_members` shares SHALL remain separate from All-Projects access. **"Keep away from AI assistants"** SHALL always take precedence over both All-Projects access and explicit `project_members` shares.

#### Scenario: Existing and new projects inherit access
- **WHEN** Alice enables "Access all projects in this workspace" for her agent in workspace "Work", where she owns "Q1", is `admin` of "Ops", and is `editor` of "Design", and later creates "Q2"
- **THEN** the agent immediately sees "Q1", "Ops", and "Q2", and does NOT see "Design".

#### Scenario: Keep away from AI assistants always wins
- **WHEN** "Ops" (or its parent project) has "Keep away from AI assistants" enabled
- **THEN** the agent receives `not_found` for "Ops" and all of its sub-projects, even when All-Projects access is enabled.

---

### Requirement: Shared-project visibility and project-admin refusal in `Share project…`
In `Share project…`, every project member (`viewer`, `editor`, `admin`, `owner`) SHALL see All-Projects inherited agents in the member list with their source labeled (e.g., `member · via workspace access (<owner>)`). Any project `owner` or `admin` SHALL be able to exclude (and re-allow) a specific All-Projects inherited agent on that project without affecting other AI assistants or other projects.

#### Scenario: Project admin refuses one inherited agent
- **WHEN** Bob, an `admin` of shared project "Ops", excludes Alice's agent in `Share project…`
- **THEN** Alice's agent immediately loses access to "Ops" (`not_found`), retains access to Alice's other projects in "Work", and other AI assistants on "Ops" are unaffected.

---

### Requirement: Assigned projectless-task access (`Access tasks outside of Projects`)
While **"Access tasks outside of Projects"** is enabled for `(agent, workspace)`, the agent SHALL see and act on projectless tasks (`project_id = null`, whether in Inbox, Today, Upcoming, or Someday) in that workspace **only if** the task belongs to the agent's owner AND the agent is one of the task's assigned people (`assignee_id == agent.user_id` OR `agent.user_id` is in `co_assignees`, per `task-assignment`). All other projectless tasks SHALL remain invisible (`not_found`). Tagging/labeling a projectless task without assigning `assignee_id` or `co_assignees` SHALL NOT grant visibility.

#### Scenario: Agent sees only assigned or co-assigned projectless tasks
- **WHEN** Alice enables "Access tasks outside of Projects" for her agent, has projectless task T1 (unassigned), T2 (assigned to Alice), and T3 (assigned to Alice with agent in `co_assignees`)
- **THEN** `list_tasks` and `get_task` for the agent return T3 and return `not_found` for T1 and T2.

#### Scenario: Unassigning revokes visibility immediately
- **WHEN** Alice removes the agent from `assignee_id` and `co_assignees` on T3
- **THEN** the agent immediately receives `not_found` for T3 and any open A2A delegation for T3 is cancelled.

---

### Requirement: Immediate revocation, auditability, and E2EE A2A guard
Turning off **"Access all projects in this workspace"** or **"Access tasks outside of Projects"** SHALL take effect immediately on the server:
- Inherited access SHALL be revoked on the next MCP/REST/sync check (`not_found`), while explicit `project_members` shares remain intact.
- Existing `assignee_id` and `co_assignees` values on tasks SHALL be preserved, while new assignments to the agent in projects it can no longer see SHALL be refused.
- Any queued or open A2A delegations for newly inaccessible projects or projectless tasks SHALL be cancelled and not sent or polled.
- Changes to workspace-access toggles and project exclusions SHALL be recorded in the **audit log**.
- Before queuing or sending any A2A delegation, the server SHALL verify that the task's project (or personal scope for projectless tasks) is not end-to-end encrypted; encrypted projects and encrypted personal scopes SHALL never be queued or sent over A2A, and the A2A connection status SHALL record `"not sent: encrypted project"`.

#### Scenario: Turning off All-Projects preserves explicit shares
- **WHEN** Alice had explicitly shared "Project A" with her agent, enabled All-Projects access (gaining "Project B"), and then disables All-Projects access
- **THEN** the agent retains access to "Project A" and immediately receives `not_found` for "Project B".

#### Scenario: Encrypted unshared project or personal scope never goes out over A2A
- **WHEN** Alice has end-to-end encryption enabled and assigns a task in an unshared encrypted project (or an encrypted projectless task) to an agent with A2A enabled
- **THEN** no A2A delegation is queued or sent, and the connection status records `"not sent: encrypted project"`.

---

### Requirement: Offline and convergence behavior
Per-workspace agent access settings and project exclusions are server-side access state, never op-log mutations. Cached directory and member lists synced to offline clients SHALL include All-Projects inherited agents so offline assignee pickers converge. Changing these settings in `Settings → AI → Agent accounts → Manage` or `Share project…` SHALL require a network connection and display an offline notice when disconnected.
