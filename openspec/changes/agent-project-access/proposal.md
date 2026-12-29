# Proposal

## Why

Today, an **Agent account** (`Settings → AI → Agent accounts → Manage`) can only see and act on shared projects it has been explicitly added to (`project_members`). Every new project must be manually shared with each agent account, whereas user-level `AI apps` tokens already see all non-excluded projects automatically. Meanwhile, user-level `AI apps` tokens cannot be used as assignable identities or trigger A2A / per-agent attribution (Issue `#3780`).

## What Changes

- **All-Projects access (`Settings → AI → Agent accounts → Manage` → `Projects` section):**
  - Add an opt-in **"Access all projects in this workspace"** toggle (off by default, per `(agent account, workspace)`) and per-project exclusions (none excluded by default).
  - When enabled, the server maintains `member` memberships in `project_members` marked with `project_members.via` (like group grants) for all existing and future projects in that workspace where the agent's owner holds `owner` or `admin` role (including the owner's unshared projects), except projects with **"Keep away from AI assistants"** enabled (including inherited from an ancestor project) or explicitly excluded in `Settings → AI → Agent accounts → Manage` or `Share project…`.
- **Shared-project visibility and refusal (`Share project…`):**
  - Show workspace-inherited agents in `Share project…` with their `via` source (e.g., `member · via workspace access (<owner>)`).
  - Allow any project `owner` or `admin` to exclude a specific workspace-inherited agent from that project without blocking all AI assistants.
- **Safety and revocation:**
  - Keep direct `project_members` grants separate from `via`-marked memberships so turning the toggle off cleanly removes only inherited memberships while preserving direct shares and historical `assignee_id` / `co_assignees` values.
  - Enforce `FullTokens().DemoDenied()` on the workspace-access route (refusing `agent` tokens, `read` tokens, and demo mode).
- **No breaking changes:** No new mandatory environment variables and no breaking changes to the op-log format.

## Out of Scope

- **Inbox and projectless tasks (`project_id = null`):** Deferred to a separate follow-up change, since today an Inbox task can only be assigned to its owner.
- **Pull-based `ot agent run` CLI runner (`#2686`):** `#2686` is a pull-based local CLI runner using an `agent` token, whereas A2A is push-based from the server. They are complementary and orthogonal: this change does not implement a runner or depend on `#2686`, while `#2686` benefits directly because an `agent` token can poll `"assigned to this agent"` or a saved view across all non-excluded workspace projects.
- Allowing `viewer` or `editor` project members to auto-attach their agent accounts to projects they do not own or administer.

## Roadmap

Advances `agent-accounts` and `a2a-dispatch` capabilities (Issue `#3780`).

## Capabilities

### Modified Capabilities
- `agent-accounts`: Add opt-in All-Projects access via server-kept `project_members.via` memberships, per-project exclusions/refusal, immediate server-side revocation, and `FullTokens().DemoDenied()` route policy.

## Impact

- **Backend:** `internal/auth` / `internal/sync` (additive server-side access state for per-workspace All-Projects access and project exclusions; server-kept `project_members.via` maintenance on toggle, project creation, sharing change, and exclusion), `internal/httpapi` (owner-only `FullTokens().DemoDenied()` workspace-access and exclusion routes), `internal/a2a` (cancellation on revocation), `internal/audit` (audit events).
- **Frontend:** `web/src/app` (`Settings → AI → Agent accounts → Manage` → `Projects` section; `Share project…` `via` source label and project-admin exclude action).
- **Docs:** `docs/` agent accounts documentation.
