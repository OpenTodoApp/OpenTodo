# Proposal

## Why

Today, an **Agent account** (`Settings → AI → Agent accounts → Manage`) can only see and act on shared projects it has been explicitly added to (`project_members`). This creates two friction points for personal and workspace workflows (Issue `#3780`):

1. **Projectless tasks (`project_id = null`, i.e., Inbox, Today, Upcoming, Someday):** An agent account cannot see or be assigned to tasks outside of projects, even though many personal workflows rely primarily on projectless tasks rather than formal projects.
2. **All-Projects access:** Every new project must be manually shared with each agent account, whereas user-level `AI apps` tokens already see all non-excluded projects automatically.

Meanwhile, user-level `AI apps` tokens cannot be used as assignable identities (`assignee_id` / `co_assignees`) or trigger A2A / per-agent attribution.

## What Changes

- **Tasks outside of Projects (`Settings → AI → Agent accounts → Manage` → `Tasks` section):**
  - Add an independent opt-in toggle **"Access tasks outside of Projects"** (off by default, per `(agent account, workspace)`), with description: *"Whether the agent can be assigned to tasks outside of projects, e.g. in Inbox, Upcoming."*
  - When enabled, the agent account sees and can act on projectless tasks in that workspace **only** when the agent is one of the task's people (`assignee_id` or `co_assignees`). Unassigned or human-only projectless tasks remain invisible (`not_found`).
- **All-Projects access (`Settings → AI → Agent accounts → Manage` → `Projects` section):**
  - Add an opt-in **"Access all projects in this workspace"** toggle (off by default, per `(agent account, workspace)`) and per-project exclusions (none excluded by default).
  - When enabled, the agent automatically gains `member` access to all existing and future projects in that workspace where its owner holds `owner` or `admin` role (including the owner's unshared projects), except projects with **"Keep away from AI assistants"** enabled (including inherited from an ancestor project) or explicitly excluded in `Settings → AI → Agent accounts → Manage` or `Share project…`.
- **Shared-project visibility and refusal (`Share project…`):**
  - Show workspace-inherited agents in `Share project…` with their access source (e.g., `member · via workspace access (<owner>)`).
  - Allow any project `owner` or `admin` to exclude a specific workspace-inherited agent from that project without blocking all AI assistants.
- **Safety, revocation, and E2EE:**
  - Keep explicit `project_members` grants separate from All-Projects access so turning the toggle off cleanly reverts to explicit shares only, while preserving historical `assignee_id` and `co_assignees` values.
  - Enforce that end-to-end encrypted projects and encrypted personal scopes are never queued or sent over A2A (`"not sent: encrypted project"`).
- **No breaking changes:** No new mandatory environment variables and no breaking changes to the op-log format.

## Out of Scope

- Pull-based `ot agent run` CLI runner (`#2686`).
  - *Relation to `#2686`:* `#2686` is a pull-based local CLI runner using an `agent` token, whereas A2A is push-based from the server. They are complementary and orthogonal: this change does not implement a runner or depend on `#2686`, while `#2686` benefits directly because an `agent` token can poll `"assigned to this agent"` or a saved view across all non-excluded workspace projects and assigned projectless tasks.
- Allowing `viewer` or `editor` project members to auto-attach their agent accounts to projects they do not own or administer.
- Exposing unassigned or non-agent-assigned projectless tasks (the agent never sees the owner's full Inbox).

## Roadmap

Advances `agent-accounts` and `a2a-dispatch` capabilities (Issue `#3780`).

## Capabilities

### Modified Capabilities
- `agent-accounts`: Add opt-in All-Projects access, per-project exclusions/refusal, and opt-in assigned projectless task access (`assignee_id` / `co_assignees`), with E2EE A2A guard and immediate server-side revocation.

## Impact

- **Backend:** `internal/auth` / `internal/sync` (additive server-side access state for per-workspace All-Projects access, project exclusions, and projectless-task access; effective-access resolution; member-list source attribution), `internal/agenttools` & `internal/httpapi` (agent read/write scope checks for projects and assigned projectless tasks; management routes), `internal/a2a` (E2EE check and cancellation on revocation), `internal/audit` (audit events).
- **Frontend:** `web/src/app` (`Settings → AI → Agent accounts → Manage` `Projects` and `Tasks` sections; `Share project…` source label and project-admin exclude action).
- **Docs:** `docs/` agent accounts and A2A documentation.
