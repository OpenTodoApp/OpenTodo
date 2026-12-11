# Tasks

## 1. Storage & Auth Lifecycle

- [x] 1.1 Add migration `internal/store/migrations/0081_agent_accounts.sql` creating the `agent_accounts(user_id, owner_id, created_at)` table and owner index, plus a migration test; verify with `go test ./internal/store/...`
- [x] 1.2 Implement agent account lifecycle in `internal/auth` (`CreateAgent`, `ListAgents`, `RenameAgent`, `DisableAgent`, `ReactivateAgent`, `DeleteAgent`, `CreateAgentToken`, `ListAgentTokens`, `RevokeAgentToken`, `IsAgentAccount`, `AgentOwnerID`), refusing interactive login/reset/passkey/OIDC paths, enforcing `checkMemberLimit` on create/reactivate, cascading owner deletion, and recording audit events in `internal/audit`; verify with unit tests via `go test ./internal/auth/... ./internal/audit/...`

## 2. Membership, Assignment & Capability Ceiling

- [x] 2.1 Enforce the `member`-only role ceiling for agent accounts in `internal/sync` workspace and project membership methods, skip default workspace creation for agent accounts, include `kind: "agent"` in member directory responses, and verify unassignment ops (`assignee_id = null`, device `server`) on agent deletion; verify with `go test ./internal/sync/...`
- [x] 2.2 Propagate `IsAgentAccount` and the human owner's `UserAllowsWrites` switch into `agenttools.Caller`, restrict agent accounts to task and comment read/write tools in shared projects they belong to (respecting `agent-project-exclusion`), and enforce the same ceiling in `internal/httpapi/agent_rest.go`; verify with `go test ./internal/agenttools/... ./internal/mcp/... ./internal/httpapi/...`

## 3. HTTP API Routes & Docs

- [x] 3.1 Register `/api/v1/agents` and `/api/v1/agents/{id}/tokens` routes in `internal/httpapi` through `routes.handle` with `signedIn.FullTokens()` (and `.DemoDenied()` on mutations), owner-only scoping, and OpenAPI/route-matrix coverage; verify with `go test ./...`
- [x] 3.2 Document agent accounts and their API routes in `docs/` and update `ROADMAP.md` and `docs/contributing/packages.md`; verify with `make docs && make docs-check`

## 4. Settings UI & Member Pickers

- [x] 4.1 Add agent account management (list, create, rename, disable/reactivate, delete, and per-agent token mint/revoke with offline notice) to Settings → AI assistants in `web/src/app`, plus a subtle agent badge in member and assignee pickers without showing synthetic emails; verify with `npm test` and `npm run build` in `web/`

## 5. Verification

- [ ] 5.1 Run `make check` and `openspec validate agent-accounts --strict` and confirm both pass cleanly

## Workflow follow-up

- Add a changelog fragment in `changelog.d/Added/agent-accounts.md` before archiving.
- Archive the change once implementation and review are complete, then run `openspec validate --all --strict`.
