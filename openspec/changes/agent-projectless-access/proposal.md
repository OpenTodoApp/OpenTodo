# Proposal

## Why

PR `#4050` (`agent-project-access`, Step 1 of `#3780`) lets an **Agent account** (`Settings → AI → Agent accounts`) work across all of its owner's projects in a workspace — including unshared projects. However, **projectless tasks** (`project_id = null`, i.e. tasks in Inbox, Today, Upcoming, or Someday) still cannot be assigned to an agent account:

- `task-assignment` currently requires that *"in the Inbox or an unshared project it MUST be the owner or empty"*.
- `agent-accounts` limits agent read/write access to shared projects in `project_members`.

For workflows where tasks start in Inbox or live outside projects, this blocks assigning a projectless task to an agent account or triggering A2A / comment replies on it.

## What Changes

Step 2 of `#3780`, scoped strictly to **projectless tasks (`project_id = null`)**:

- **Allow assigning an owner's active agent accounts to projectless tasks (`task-assignment`):**
  - On a `project_id = null` task, the task owner MAY set `assignee_id` (or `co_assignees`) to any **active (non-disabled)** agent account they own.
  - Assigning to another user's agent account, a disabled agent, or another human user remains rejected.
- **Per-task visibility only — never whole-Inbox (`agent-accounts`, `comments`, `rich-text-editing`):**
  - An agent account sees and can act on (read, update, comment — respecting owner AI write switches) a projectless task **only** when the task belongs to its owner AND the agent is currently assigned (`assignee_id` or `co_assignees`).
  - Unassigned or human-assigned projectless tasks remain invisible (`not_found`). Tagging or `@mentioning` a projectless task (in comments or task notes) without assigning the agent does not grant visibility.
  - On projectless tasks where an active agent *is* assigned or co-assigned, `@mention` completion and stored mentions work for that agent in both comments (`comments` `mentions`) and task notes (`rich-text-editing` `note_mentions`).
- **Clean lifecycle on move, unassign, and revocation:**
  - Moving an agent-assigned projectless task into a project where the agent lacks access (e.g. `"Keep away from AI assistants"` or a project the agent is not a member of) triggers server-authored unassignment (`device: server`) and cancels any open A2A delegation.
  - Unassigning the agent, disabling it, or deleting it immediately revokes visibility (`not_found`) and cancels any open A2A delegation.
- **No toggle by default (with Option A noted for maintainer review):**
  - **Recommended (Option B):** No separate workspace/agent toggle for projectless tasks. Because the agent only sees tasks explicitly assigned to it, **per-task assignment *is* the opt-in**, avoiding redundant friction and ambiguous "what happens to existing Inbox assignments when toggled off" semantics.
  - **Alternative for review (Option A):** Add an off-by-default `"Access tasks outside of Projects"` switch per `(agent, workspace)` in `Settings → AI → Agent accounts`, symmetric with `"All your projects in <workspace>"`, if maintainers prefer a strict per-agent kill switch and cleaner Inbox assignee pickers.
- **No breaking changes:** No new mandatory environment variables, no op-log schema changes, and no new dependencies.

## Out of Scope

- Whole-Inbox or unassigned projectless task visibility for agent accounts.
- Pull-based `ot agent run` CLI runner (`#2686`). (Orthogonal: `#2686` benefits directly because an `agent` token can query tasks assigned to it across projects and projectless tasks.)
- Unshared projects (already covered by `#4050` via `agent-project-access`).

## Roadmap

Advances `agent-accounts`, `task-assignment`, and `a2a-dispatch` capabilities (Issue `#3780`, Step 2).

## Capabilities

### Modified Capabilities
- `task-assignment`: Allow `project_id = null` tasks to be assigned to the owner's active agent accounts, and unassign via server-authored ops if moved into an inaccessible project.
- `agent-accounts`: Extend agent read/write visibility to `project_id = null` tasks assigned to the agent, show the owner's active agents in the projectless assignee picker, and enforce immediate revocation + E2EE A2A guards.
- `comments`: Allow `@mention` completion and stored mentions for active agents already assigned/co-assigned to a `project_id = null` task (dropping unassigned mentions; never granting visibility via `@mention`).
- `rich-text-editing`: Allow `@mention` completion and `note_mentions` retention in task notes for active agents already assigned/co-assigned to a `project_id = null` task (matching `comments`).

## Impact

- **Backend:** `internal/sync` (op validation for `project_id = null` `assignee_id` / `co_assignees`; server-authored unassign on move into inaccessible project), `internal/agenttools` & `internal/httpapi` (agent task/comment queries and mutations scoped to `assignee_id` / `co_assignees` on `project_id = null`), `internal/a2a` (E2EE check on personal/encrypted scope and cancellation on unassign/move).
- **Frontend:** `web/src/app` (include owner's active agent accounts in the assignee picker for projectless tasks, visibly badged as agents).
- **Docs:** `docs/` agent accounts and task assignment documentation.
