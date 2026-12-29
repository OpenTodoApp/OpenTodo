# Spec Delta: `agent-accounts`

## Purpose

Extends `agent-accounts` with opt-in per-workspace **All-Projects access** (`Settings → AI → Agent accounts → Manage` → `Projects`) backed by server-kept `project_members.via` memberships, project-level visibility and refusal (`Share project…`), `FullTokens().DemoDenied()` route enforcement, and immediate server-side revocation.

## ADDED Requirements

### Requirement: Per-workspace All-Projects access setting
For each workspace an agent account's human owner belongs to, the server SHALL store an opt-in **"Access all projects in this workspace"** boolean (`false` by default) and a per-project exclusion set (empty by default) as server-side access state (never written to the op log, changeable only with a network connection).

Only the agent's human owner SHALL view or modify this setting via `Settings → AI → Agent accounts → Manage` or `/api/v1/agents/{id}/workspaces/{workspaceId}/access`. The route SHALL require a full user session or `full` API token and SHALL refuse `agent` tokens, `read` tokens, and demo-mode sessions (`FullTokens().DemoDenied()`).

#### Scenario: Default is off
- **WHEN** a user creates a new agent account
- **THEN** "Access all projects in this workspace" is `false` for every workspace, and the agent sees only explicitly shared projects.

#### Scenario: Non-owner is refused
- **WHEN** another user (including a workspace `admin` or `owner`) calls `GET` or `PUT` on someone else's agent workspace-access route
- **THEN** the server refuses with `404 not_found` and changes nothing.

#### Scenario: Unauthenticated request
- **WHEN** an unauthenticated request calls `/api/v1/agents/{id}/workspaces/{workspaceId}/access`
- **THEN** the server responds with `401 unauthorized`.

#### Scenario: Agent or read token is refused
- **WHEN** a request authenticated with an `agent` or `read` token calls `/api/v1/agents/{id}/workspaces/{workspaceId}/access`
- **THEN** the server refuses with `403 forbidden` and changes nothing.

#### Scenario: Demo mode is refused
- **WHEN** a demo-mode session calls `/api/v1/agents/{id}/workspaces/{workspaceId}/access`
- **THEN** the server refuses the request as demo-denied and changes nothing.

#### Scenario: Invalid input
- **WHEN** an owner sends a malformed body to `PUT /api/v1/agents/{id}/workspaces/{workspaceId}/access`
- **THEN** the server responds with `400 invalid_input` and changes nothing.

---

### Requirement: Server-kept `project_members.via` memberships and precedence
While **"Access all projects in this workspace"** is enabled for `(agent, workspace)`, the server SHALL maintain `member` memberships in `project_members` marked with `project_members.via` (like group grants in `project-sharing`) for every existing and newly created project in that workspace where:
1. The agent's owner holds the `owner` or `admin` role (including the owner's unshared projects in that workspace); AND
2. Neither the project nor any ancestor project has **"Keep away from AI assistants"** enabled; AND
3. The project is not excluded for that agent in `Settings → AI → Agent accounts → Manage` or `Share project…`.

Direct `project_members` grants (empty `via`) SHALL remain separate from `via`-marked memberships. **"Keep away from AI assistants"** SHALL always take precedence over both All-Projects `via` memberships and direct `project_members` grants.

#### Scenario: Existing and new projects receive `via` memberships
- **WHEN** Alice enables "Access all projects in this workspace" for her agent in workspace "Work", where she owns "Q1", is `admin` of "Ops", and is `editor` of "Design", and later creates "Q2"
- **THEN** the server maintains `project_members` rows with `via` for "Q1", "Ops", and "Q2", and creates no membership for "Design".

#### Scenario: Keep away from AI assistants always wins
- **WHEN** "Ops" (or its parent project) has "Keep away from AI assistants" enabled
- **THEN** the agent has no effective membership on "Ops" or its sub-projects and receives `not_found`, even when All-Projects access is enabled.

---

### Requirement: Shared-project visibility and project-admin refusal in `Share project…`
In `Share project…`, every project member (`viewer`, `editor`, `admin`, `owner`) SHALL see All-Projects inherited agents in the member list with their `via` source labeled (e.g., `member · via workspace access (<owner>)`). Any project `owner` or `admin` SHALL be able to exclude (and re-allow) a specific All-Projects inherited agent on that project without affecting other AI assistants or other projects.

#### Scenario: Project admin refuses one inherited agent
- **WHEN** Bob, an `admin` of shared project "Ops", excludes Alice's agent in `Share project…`
- **THEN** the server removes the `via`-marked membership for Alice's agent on "Ops" (`not_found`), keeps Alice's agent on Alice's other projects in "Work", and leaves other AI assistants on "Ops" unaffected.

---

### Requirement: Immediate revocation and auditability
Turning off **"Access all projects in this workspace"** SHALL take effect immediately on the server:
- Server-kept `project_members.via` memberships SHALL be removed immediately (`not_found` on the next MCP/REST/sync check), while direct `project_members` grants remain intact.
- Existing `assignee_id` and `co_assignees` values on tasks SHALL be preserved, while new assignments to the agent in projects it can no longer see SHALL be refused.
- Any queued or open A2A delegations for newly inaccessible projects SHALL be cancelled and not sent or polled.
- Changes to workspace-access toggles and project exclusions SHALL be recorded in the **audit log**.

#### Scenario: Turning off All-Projects preserves direct shares
- **WHEN** Alice had directly shared "Project A" with her agent, enabled All-Projects access (gaining `via` membership on "Project B"), and then disables All-Projects access
- **THEN** the agent retains its direct membership on "Project A" and immediately loses membership on "Project B" (`not_found`).

---

### Requirement: Offline and convergence behavior
Per-workspace All-Projects settings, project exclusions, and `project_members.via` memberships are server-side access state, never op-log mutations. Cached directory and member lists synced to offline clients SHALL include `project_members.via` memberships so offline assignee pickers converge. Changing these settings in `Settings → AI → Agent accounts → Manage` or `Share project…` SHALL require a network connection and display an offline notice when disconnected.
