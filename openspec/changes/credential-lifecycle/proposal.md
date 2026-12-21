# Proposal

## Why

Two credential events do less than people expect from them:

1. **Changing the password** ends the other sessions and the signed-in apps, but keeps the account's connected AI apps (MCP OAuth grants) and its remembered browsers (which skip the second factor). Someone changes their password because they suspect it was seen; a grant connected or a browser remembered with it should end too. A reset link forgets remembered browsers already but keeps OAuth grants as well. This closes the gap where access obtained with an old password outlives the change.
2. **Reactivating an agent account.** An agent account that the owner or an admin deactivated through user administration can be re-enabled by the member who owns it, through the agent routes. An administrator's decision should hold until an administrator reverses it.

## What Changes

- **Password change** (`POST /api/v1/me/password`) also revokes the account's MCP OAuth grants, deletes their access tokens, and forgets its remembered browsers, in the same transaction. The current session stays; personal API tokens and app passwords stay, as today.
- **Password reset** through a link also revokes the account's MCP OAuth grants and their access tokens (it already ends sessions and forgets remembered browsers). Personal API tokens stay.
- **Who deactivated an account is recorded** (an additive, nullable column). Deactivation through user administration records the acting owner or admin; disabling an agent from the agent routes records its owning member; deactivating a human that cascades to their agents records the acting administrator on each agent.
- **An administrator's deactivation holds.** An agent account deactivated by the owner or an admin is reactivated only by the owner or an admin (`POST /api/v1/users/{id}/reactivate`); the owning member's reactivate answers 403 `forbidden` unless that member is the owner or an admin. The owning member's own disable and enable work as today. The agent list says "Deactivated by an administrator" instead of offering Reactivate.
- Docs: `docs/security/` (what a password change ends), the account and Settings → Security docs, the agent accounts docs.

Not **BREAKING**: no new environment variable, no op change. The column is additive.

## Out of scope

- Revoking personal API tokens or CalDAV app passwords on a password change ("Sign out everywhere" does that, and scripts would break silently).
- Notifying the person by email about a password change.
- Any other administrator lock (roles, second-factor resets) beyond deactivation.

## Roadmap

No `ROADMAP.md` item covers it. It is hardening from an internal review of the server, in the area of the threat model of `external-security-review` (1.0 "Trust"). The agent rule touches the open change `agent-accounts`, whose "Human-owned agent accounts" scenarios this change keeps true.

## Capabilities

### Modified Capabilities

- `user-administration`: "Self-service password change", "Using a reset link", "Deactivation" and "Reactivation"; a new requirement for agent accounts deactivated by an administrator.
- `mfa`: "Trusted devices" are also forgotten on a password change.

## Impact

- `internal/auth/users.go` (`ChangePassword`, `ResetPassword`, deactivation), `internal/auth/agents.go` (`DisableAgent`, `ReactivateAgent`, the cascade), one SQL migration adding `user_status.deactivated_by`, `internal/httpapi` (agent routes and the agent list JSON), the agent accounts panel in `web/src/app` and its strings.
- No dependency, no op, no sync change.
