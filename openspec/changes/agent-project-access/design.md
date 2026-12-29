# Design

## Context

`agent-accounts` stores each agent as a `users` row paired with `agent_accounts(user_id, owner_id, created_at)` and limits agent read/write access to projects listed in `project_members`. `agent-project-exclusion` stores per-project `"Keep away from AI assistants"` state as server-side access state. `task-assignment` supports `assignee_id` and `co_assignees` (`Any of the people counts`).

## Goals / Non-Goals

**Goals:**
- Let an agent's owner opt into **Access tasks outside of Projects** (`Tasks` section) and/or **Access all projects in this workspace** (`Projects` section) independently per `(agent account, workspace)`.
- Keep explicit `project_members` rows untouched by All-Projects access so toggling it off cleanly reverts to explicit shares.
- Give project `owner` and `admin` members visibility and per-agent refusal control in `Share project…`.
- Guarantee encrypted projects and encrypted personal scopes never go out over A2A.

**Non-Goals:**
- Changing op-log schemas or sync convergence semantics (all new toggles are server-side access state).
- Implementing `#2686` (`ot agent run`) or changing `viewer`/`editor` project-sharing permissions.

## Decisions

### D1. Additive server-side access tables (no op-log changes)
Store workspace-level agent settings and project-level exclusions as server-side access state:
- `agent_workspace_access(agent_id, workspace_id, access_all_projects, access_projectless_tasks, updated_at)` — both booleans default `false`.
- `agent_project_exclusions(agent_id, project_id, excluded_by, created_at)` — records exclusions set either by the agent's owner in `Settings → AI → Agent accounts → Manage` or by a project `owner`/`admin` in `Share project…`.

**Why:** Keeping `agent_workspace_access` and `agent_project_exclusions` separate from `project_members` ensures turning off `"Access all projects in this workspace"` immediately revokes inherited access while preserving explicit `project_members` shares.

### D2. Effective access resolution
- **Projects:** Effective access is `(explicit project_members) OR (access_all_projects AND owner is project owner/admin)` **AND NOT** `(Keep away from AI assistants on project or any ancestor)` **AND NOT** `(entry in agent_project_exclusions)`.
- **Projectless tasks (`project_id IS NULL`):** Accessible if and only if `access_projectless_tasks` is enabled for `(agent, task.workspace_id)` **AND** `(task.assignee_id == agent.user_id OR agent.user_id IN task.co_assignees)` **AND** `task.owner_id == agent.owner_id`.

### D3. Roles & Permissions in `Share project…`

| Role | Can see (Existing) | Can see (New) | Can change (Existing) | Can change (New) |
| :--- | :--- | :--- | :--- | :--- |
| **viewer** | Project members (including explicit agents with `kind: "agent"`) and `"AI assistants"` state. | Same, plus All-Projects inherited agents labeled with source (e.g. `member · via workspace access (<owner>)`). | Nothing. | Nothing. |
| **editor** | Same as `viewer`. | Same as `viewer`. | Nothing. | Nothing. |
| **admin** | Same as `viewer`. | Same as `viewer`. | Manage explicit members (except `owner`), toggle `"Keep away from AI assistants"`. | Same, plus exclude/re-allow a specific All-Projects inherited agent on this project. |
| **owner** | Same as `viewer`. | Same as `viewer`. | Everything `admin` can do, plus manage admins / delete / transfer project. | Same as `admin`. |

### D4. Revocation, token rotation, and E2EE
- Turning off either toggle immediately revokes access on the next server check (`not_found`), preserves historical `assignee_id` / `co_assignees` values, and cancels queued or open A2A delegations for newly inaccessible entities.
- Disabling the agent or revoking a leaked `agent` token immediately returns `401 unauthorized`; toggling off All-Projects / projectless access immediately shrinks blast radius and is recorded in the audit log.
- Before queuing or sending any A2A delegation, `internal/a2a` verifies the target project (or personal scope for projectless tasks) is not end-to-end encrypted; if encrypted, nothing is queued or sent and status records `"not sent: encrypted project"`.

### Data-Model, Dependency & Interface Budget Impact
- **Database:** Two additive tables (`agent_workspace_access`, `agent_project_exclusions`); zero changes to `ops` or entity schemas.
- **Dependencies:** None. Container image size and runtime memory impact: **0 bytes / negligible**.
- **Interface budget (`docs/interface-guide.md`):** Changes live exclusively inside existing `Settings → AI → Agent accounts → Manage` (`Projects` and `Tasks` sections) and `Share project…`. Zero new sidebar destinations (≤6), zero new list chrome rows (≤2), zero new default task properties (≤7), and ≤3 vertical scroll regions preserved. All toggles are keyboard-accessible.
