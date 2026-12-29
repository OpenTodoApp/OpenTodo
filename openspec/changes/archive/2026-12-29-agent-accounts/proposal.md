# Proposal

## Why

Today, AI agents authenticate to OpenTodo with `agent`-scoped API tokens belonging to a human account. Multiple tokens can carry distinct names in entity history, but they cannot be assigned tasks, mentioned in comments, or distinguished as separate actors in shared projects because `assignee_id` and project membership require a user account. Giving each agent (for example, "Chore manager" or "Email assistant") its own lightweight agent account makes task assignment and shared-project collaboration work natively for agents while keeping one human owner in full control.

## What Changes

- Introduce **agent accounts**: a new account kind owned by a single human user, with no password, no browser session, no passkeys, and no UI login.
- Allow a human owner to create, rename, disable, reactivate, and delete their own agent accounts, and to mint and revoke `agent`-scoped API tokens bound to each agent account.
- Allow agent accounts to be added as members of workspaces and shared projects (at most the `member` role, never `owner` or `admin`), so tasks can be assigned to them and comments/activity attribute their actions under their own name.
- Enforce a strict capability ceiling for agent accounts: they may only read and write tasks and comments in shared projects they belong to (via MCP and agent REST routes, respecting existing owner/user write switches and `agent-project-exclusion`), and may never change membership, create projects or workspaces, or administer settings or credentials.
- Count active agent accounts toward a hosted tenant's member limit (`multi-tenant-host`), with no limit on self-hosted servers.
- Add UI in Settings → AI assistants (or Agents) for managing a user's agent accounts and their tokens, while keeping existing sidebar/list chrome budgets unchanged.
- No new mandatory environment variables and no breaking changes to the op log format.

## Out of Scope

- **Outbound A2A dispatch** (sending assigned tasks to an external agent's A2A endpoint and polling for status) — planned as a separate follow-up change (`a2a-dispatch`) built on top of `agent-accounts`.
- **Inbound A2A server** (exposing OpenTodo as an A2A endpoint).
- **Agent-only / human-locked workspaces** — noise isolation and privacy are already covered by excluding a workspace from All workspaces (`all-workspaces`) and `agent-project-exclusion`.
- **End-to-end encrypted project access by server-side agents** — unchanged from existing `mcp-server` / `local-mcp-decryption` rules.

## Roadmap

New frontier AI integration capability (not yet listed in `ROADMAP.md`; to be added when this change is accepted).

## Capabilities

### New Capabilities
- `agent-accounts`: Human-owned, non-interactive agent accounts that authenticate solely with `agent`-scoped API tokens, participate in shared projects as assignable members, and are restricted to task and comment operations.

### Modified Capabilities
<!-- No existing capability requirements change; task assignment, workspaces, and hosted member limits apply to agent accounts through the existing user model. -->

## Impact

- **Backend**: `internal/auth` (agent account side table, lifecycle methods, token binding, login refusal), `internal/httpapi` (owner-scoped agent account & token routes, policy checks), `internal/agenttools` & `internal/httpapi/agent_rest.go` (capability ceiling for agent accounts), `internal/sync` (workspace/project membership role ceiling, activity attribution), `internal/audit` (audit events for agent account lifecycle), `internal/store/migrations` (additive side table).
- **Frontend**: `web/src/app` (Settings UI to create/manage agent accounts and their tokens; agent badge in member/assignee pickers).
- **Docs**: `docs/` user and API documentation for agent accounts; `AGENTS.md` / `docs/contributing/packages.md` kept in sync.
