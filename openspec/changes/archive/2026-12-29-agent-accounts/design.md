# Design

## Context

See `proposal.md` for motivation. OpenTodo already has `agent`-scoped API tokens (`auth.ScopeAgent`), per-token workspace reach (`token-workspaces`), `agent:<token-id>` device attribution, `agent-project-exclusion`, and `task-assignment` (which requires `assignee_id` to be a member of the task's shared project). This design adds first-class agent accounts on top of the existing `users` table without changing the op-log format or adding any external dependencies.

## Goals / Non-Goals

**Goals:**
- Represent each agent as a real `users` row so `task.assignee_id`, `project_members`, `workspace_members`, `comments`, `activity`, and `checkMemberLimit` work uniformly.
- Keep `users` schema untouched by storing agent metadata in an additive side table (`agent_accounts`).
- Guarantee non-interactive auth (no password, no sessions, no passkeys, no OIDC) and a strict tasks-and-comments-only capability ceiling.
- Keep the UI inside Settings → AI assistants with zero additions to sidebar destinations, list chrome, or default task properties.

**Non-Goals:**
- Outbound A2A dispatch (`a2a-dispatch` will build on `agent_accounts` in a follow-up change).
- Inbound A2A server or agent-only workspaces.
- Server-side E2EE decryption for agent accounts.

## Decisions

### D1. Reuse `users` + additive `agent_accounts` side table
Agent accounts are stored as a row in `users` (with a synthetic non-routable email like `agent+<id>@agent.local`, an unusable sentinel `password_hash` that bcrypt/argon2 verification always rejects, and `role = 'member'`) paired with a row in a new table:

```sql
CREATE TABLE agent_accounts (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  owner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL
);
CREATE INDEX agent_accounts_owner ON agent_accounts(owner_id);
```

- **Why**: Every foreign key (`api_tokens.user_id`, `workspace_members.user_id`, `project_members.user_id`, `ops.user_id`, `user_status.user_id`) works out of the box, `checkMemberLimit` automatically counts active agent accounts (and ignores disabled ones via `user_status.deactivated_at`), and SQLite never needs `ALTER TABLE users`.
- **Alternative**: Separate `agents` table outside `users`. Rejected because `assignee_id`, `project_members`, `workspace_members`, and `api_tokens` would all need polymorphic joins and parallel validation paths.

### D2. Disable/reactivate via existing `user_status.deactivated_at`
Disabling an agent account sets `user_status.deactivated_at` (just like `Deactivate` for human users), which immediately blocks `UserByTokenInfo` and excludes the agent from `checkMemberLimit`. Reactivating clears it (re-checking `checkMemberLimit` inside the transaction).

### D3. Non-interactive auth enforcement
`auth.Service` checks `agent_accounts` in `Authenticate`, `RequestPasswordReset`, `IssuePasswordReset`, `BeginPasskeyLogin`, and OIDC linking, refusing all interactive login paths. `CreateAgentToken` only accepts `auth.ScopeAgent` (with optional `Workspaces` reach).

### D4. Capability ceiling in `agenttools` and `agent_rest`
`agenttools.Caller` gains `IsAgentAccount bool`. When `IsAgentAccount` is true:
- Write tools are restricted to task and comment mutations (`create_tasks`, `update_tasks`, `complete_tasks`, `reopen_tasks`, `move_tasks`, `schedule_tasks`, `trash_tasks`, `add_comment`, etc.) within shared projects the agent belongs to; `create_project`, `update_project`, `create_label`, `create_section`, etc. are not offered and return `forbidden` if invoked.
- The user write switch (`UserAllowsWrites`) is read from the agent's human `owner_id`, so flipping "Allow AI assistants to make changes" off on the owner's account immediately pauses all of their agents too.
- `agentRoute` in `internal/httpapi/agent_rest.go` enforces the same ceiling on REST.

### D5. Membership role ceiling
`sync.Service` checks `isAgentAccount` when adding or updating workspace/project members: any role other than `member` is rejected with `ErrInvalidInput`. Agent accounts do not get a personal default workspace (`workspaces` default creation is skipped for agent accounts).

### D6. Activity and UI presentation
- `WorkspacePerson` and project member responses include `kind: "agent"` (additive JSON field, omitted for human accounts) so member/assignee pickers can show a subtle agent badge.
- `activity` already attributes ops by `op.Actor` (`user_id`); because the agent has its own `user_id`, its edits and comments naturally group under its own name instead of merging into its owner's edits.

### Data-Model & Dependency Impact
- **Database**: One new additive table `agent_accounts` (migration `0081_agent_accounts.sql`). No changes to `ops`, `fields`, or existing op schema fields.
- **Dependencies**: None. Container image size and runtime memory impact: **0 bytes / negligible**.
- **Interface budget (`docs/interface-guide.md`)**: Management lives inside existing Settings → AI assistants (no new sidebar destination, stays within ≤6 primary destinations). List screens, chrome rows (≤2), default task properties (≤7), scroll regions (≤3), and keyboard shortcuts are untouched.

## Risks / Trade-offs

- **Synthetic email in `users.email`** → Ensure UI never displays `agent+<id>@agent.local` (always display `name` and `kind: "agent"`), and exclude agent accounts from email digests, invitations, and password-reset flows.
- **Owner account deletion** → Deleting a human user must cascade-delete their agent accounts and run `beforeDelete` / unassignment ops for each agent in the same transaction so no orphaned agent accounts or dangling assignments remain.
- **E2EE accounts** → Server-side agent accounts cannot decrypt E2EE projects; existing `mcp-server` encrypted-account rules continue to apply without change.

## Migration Plan

1. Apply additive migration `0081_agent_accounts.sql` on startup.
2. Existing human accounts, tokens, and workspaces are unaffected.
3. Rollback is safe: older binaries ignore the `agent_accounts` table; any agent accounts created would simply appear as deactivated or standard member rows with unusable password hashes.
