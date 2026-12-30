# Design

## Context

- `task-assignment` currently enforces: *"In a shared project the assignee MUST be a current member; in the Inbox or an unshared project it MUST be the owner or empty."*
- `#4050` (`agent-project-access`) solved unshared projects by materializing `project_members` rows (`via = "workspace-access"`). Projectless tasks (`project_id = null` — Inbox, Today, Upcoming, Someday) have no `project_members` table, so access cannot be modeled via project membership.
- `agent-accounts` stores each agent as a `users` row paired with `agent_accounts(user_id, owner_id, disabled_at, created_at)` and delivers them in the cached directory so offline pickers work without network.

## Goals / Non-Goals

**Goals:**
- Let a user assign their own active agent accounts to their own projectless (`project_id = null`) tasks using existing `assignee_id` / `co_assignees` ops.
- Scope agent visibility on `project_id = null` strictly to tasks currently assigned to that agent (`assignee_id == agent.user_id` or `agent.user_id IN co_assignees`).
- Preserve local-first offline assignment and convergent sync without introducing new op fields or server access tables.

**Non-Goals:**
- Granting an agent read access to unassigned or human-only projectless tasks (whole-Inbox access).
- Changing permissions for shared projects or `project_members`.
- Implementing `#2686` (`ot agent run`).

## Decisions

### D1. Assignment-as-opt-in (Option B) vs. Per-agent toggle (Option A)

**Recommendation — Option B (no separate toggle):**
Unlike `"All your projects in <workspace>"` (which grants bulk read/write access to many projects), a projectless task is never visible to an agent unless the owner explicitly assigns it. Therefore, **explicit assignment *is* the opt-in**:
- Zero new server tables or settings routes.
- Zero ambiguous "toggle-off" semantics (no need to choose between destructively unassigning Inbox tasks or leaving stale assignments blocked).
- Matches how an owner can already add their own agent to any owned project at once without invitation.

**Alternative — Option A (open question for maintainer):**
If maintainers prefer a symmetric off-by-default switch (to keep Inbox assignee pickers uncluttered when a user has many project-specific agents, or to enforce a hard per-agent "never personal tasks" fence), add a boolean `access_projectless_tasks` (default `false`) to `agent_workspace_access` (`0092_agent_workspace_access.sql`) exposed under `Settings → AI → Agent accounts → an agent` and `GET`/`PUT /api/v1/agents/{id}/workspaces/{workspaceId}/access`. Turning it off would either block new assignments only or issue server-authored unassign ops on `project_id = null` tasks.

### D2. Effective visibility & op validation for `project_id = null`

**Existing vs. New behavior:**
- **Existing (`task-assignment`):** `project_id = null` allows `assignee_id` ∈ `{null, task.owner_id}` (and `co_assignees` ⊆ `{task.owner_id}`).
- **New (`task-assignment`):** `project_id = null` allows `assignee_id` (and each entry in `co_assignees`) ∈ `{task.owner_id} ∪ {active agent_accounts owned by task.owner_id}`. Any other account (another human, a disabled agent, or someone else's agent) is rejected with `not_a_member`.
- **Existing (`agent-accounts`):** Agent REST/MCP routes allow tasks only in `project_members` projects.
- **New (`agent-accounts`):** Agent REST/MCP routes additionally allow a `project_id = null` task if and only if `task.owner_id == agent.owner_id` AND (`task.assignee_id == agent.user_id` OR `agent.user_id IN task.co_assignees`) AND `agent.disabled_at IS NULL`.
- **New (`comments` & `rich-text-editing`):** On `project_id = null` tasks, `@mention` completion and server-side mention retention (`mentions` on comments and `note_mentions` on task notes) allow active agents owned by `task.owner_id` that are currently in `assignee_id` or `co_assignees`; other mentions on `project_id = null` tasks are dropped as before, and `@mention` never grants task visibility.

### D3. Task movement, revocation, and E2EE

- **Moving a projectless task into a project:** When a `project_id = null` task assigned to an agent is moved (`project_id` set to `P`), the server checks if the agent is an effective member of `P` (not excluded and not under `"Keep away from AI assistants"`). If not, the server writes `assignee_id = null` / removes the agent from `co_assignees` (`device: server`) and cancels any open A2A delegation for that task.
- **Unassign / Disable / Delete:** Unassigning the agent immediately revokes visibility (`not_found`) and cancels any open A2A delegation. Disabling or deleting the agent already triggers server-authored unassignment (`agent-accounts`) and revokes tokens (`401 unauthorized`).
- **Offline convergence:** Assignments are ordinary `assignee_id` / `co_assignees` ops. Offline assignment to a cached active agent succeeds locally and syncs via LWW. If the agent was disabled or deleted before sync, the server rejects the op (`not_a_member`) and the client converges to the server state.
- **E2EE guard:** Consistent with `a2a-dispatch`, if the owner's account/scope is end-to-end encrypted, assigning an agent to a projectless task may be stored locally, but no A2A delegation is queued or sent (`"not sent: encrypted project"`).

### Data-Model, Dependency & Interface Budget Impact

- **Database:** Zero new tables or columns under Option B (additive 1-column extension to `agent_workspace_access` if Option A is chosen). Zero op-log schema changes.
- **Dependencies:** None. Container image size and runtime memory impact: **0 bytes**.
- **Interface budget (`docs/interface-guide.md`):** No new screens, sidebar destinations (≤6), list chrome rows (≤2), or default task properties (≤7). Only adds the owner's active agent accounts (with existing agent badge) to the existing assignee picker on projectless tasks.
