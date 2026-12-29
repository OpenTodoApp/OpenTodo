# Design

## Context

`agent-accounts` stores each agent as a `users` row paired with `agent_accounts(user_id, owner_id, created_at)` and limits agent read/write access to projects in `project_members`. `project-sharing` already supports `project_members.via` to attribute server-kept memberships (such as group grants) separately from direct grants. `agent-project-exclusion` stores per-project `"Keep away from AI assistants"` state as server-side access state. `a2a-dispatch` already refuses to delegate tasks in encrypted projects (`"not sent: encrypted project"`).

## Goals / Non-Goals

**Goals:**
- Let an agent's owner opt into **Access all projects in this workspace** (`Projects` section) per `(agent account, workspace)`.
- Model inherited access as server-kept `project_members` rows marked with `via` (like group grants), keeping direct `project_members` grants untouched.
- Give project `owner` and `admin` members visibility and per-agent refusal control in `Share project…`.
- Enforce `FullTokens().DemoDenied()` on the workspace-access route.

**Non-Goals:**
- Inbox and projectless tasks (deferred to a separate follow-up change).
- Changing op-log schemas or sync convergence semantics (all new toggles and server-kept memberships are server-side access state).
- Adding duplicate E2EE A2A rules (already handled by `a2a-dispatch`).
- Implementing `#2686` (`ot agent run`) or changing `viewer`/`editor` project-sharing permissions.

## Decisions

### D1. Server-kept `project_members.via` memberships + additive settings tables
Store workspace-level agent settings and project-level exclusions as server-side access state:
- `agent_workspace_access(agent_id, workspace_id, access_all_projects, updated_at)` — `access_all_projects` defaults `false`.
- `agent_project_exclusions(agent_id, project_id, excluded_by, created_at)` — records exclusions set either by the agent's owner in `Settings → AI → Agent accounts → Manage` or by a project `owner`/`admin` in `Share project…`.
- **Server-kept memberships (`project_members.via`):** When `access_all_projects` is enabled (and whenever a project is created, its sharing/role changes, `"Keep away from AI assistants"` toggles, or an exclusion changes), the server reconciles `project_members` rows for that agent with `via` set to the workspace-access grant (e.g., `workspace:<workspace_id>` / owner attribution), mirroring how group grants populate `project_members.via`.

**Why:** Using `project_members.via` reuses existing membership checks, assignee pickers, `task-assignment`, `Share project…` member lists, and offline directory sync uniformly. Direct `project_members` grants have empty `via`, so turning off `"Access all projects in this workspace"` or excluding a project deletes only the `via`-marked rows while preserving direct shares.

### D2. Effective membership reconciliation
A server-kept `project_members.via` row exists for `(agent, project)` if and only if:
1. `access_all_projects` is `true` for `(agent, project.workspace_id)`; AND
2. The agent's owner holds `owner` or `admin` role on `project` (including unshared projects); AND
3. Neither `project` nor any ancestor project has `"Keep away from AI assistants"` enabled; AND
4. `(agent, project)` is not in `agent_project_exclusions`.

### D3. Roles & Permissions in `Share project…`

| Role | Can see (Existing) | Can see (New) | Can change (Existing) | Can change (New) |
| :--- | :--- | :--- | :--- | :--- |
| **viewer** | Project members (including explicit agents with `kind: "agent"`) and `"AI assistants"` state. | Same, plus All-Projects inherited agents labeled via `project_members.via` (e.g. `member · via workspace access (<owner>)`). | Nothing. | Nothing. |
| **editor** | Same as `viewer`. | Same as `viewer`. | Nothing. | Nothing. |
| **admin** | Same as `viewer`. | Same as `viewer`. | Manage explicit members (except `owner`), toggle `"Keep away from AI assistants"`. | Same, plus exclude/re-allow a specific All-Projects inherited agent on this project. |
| **owner** | Same as `viewer`. | Same as `viewer`. | Everything `admin` can do, plus manage admins / delete / transfer project. | Same as `admin`. |

### D4. Route policy & revocation
- Management routes (`/api/v1/agents/{id}/workspaces/{workspaceId}/access` and owner exclusion routes) use `signedIn.FullTokens().DemoDenied()`, refusing `agent` tokens, `read` tokens, and demo-mode sessions.
- Turning off `"Access all projects in this workspace"` immediately removes `via`-marked `project_members` rows (`not_found` on next check), preserves historical `assignee_id` / `co_assignees` values, cancels queued or open A2A delegations for newly inaccessible projects, and writes an audit event.

### Data-Model, Dependency & Interface Budget Impact
- **Database:** Two additive tables (`agent_workspace_access`, `agent_project_exclusions`) plus `project_members.via` workspace-grant attribution; zero changes to `ops` or entity schemas.
- **Dependencies:** None. Container image size and runtime memory impact: **0 bytes / negligible**.
- **Interface budget (`docs/interface-guide.md`):** Changes live exclusively inside existing `Settings → AI → Agent accounts → Manage` (`Projects` section) and `Share project…`. Zero new sidebar destinations (≤6), zero new list chrome rows (≤2), zero new default task properties (≤7), and ≤3 vertical scroll regions preserved. All toggles are keyboard-accessible.
