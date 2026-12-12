# Design

## Context

| Event | Sessions | Signed-in apps | Remembered browsers | OAuth grants (AI apps) | API tokens, app passwords |
| --- | --- | --- | --- | --- | --- |
| Sign out everywhere | all | ended | forgotten | revoked | revoked |
| Reset link | all | ended | forgotten | **kept** | kept |
| Password change | all but the current | ended | **kept** | **kept** | kept |

`ChangePassword` and `ResetPassword` are in `internal/auth/users.go`; `SignOutEverywhere` shows the statements needed. A grant's access token is an `api_tokens` row named by `mcp_oauth_grant.token_id`; revoking the grant alone leaves that access token valid until it expires (one hour), so the token is deleted with it, as `RevokeGrant` and `SignOutEverywhere` do.

Agent accounts (`internal/auth/agents.go`) are deactivated through `user_status.deactivated_at`, by three paths: the owning member's disable (`DisableAgent`), user administration (`POST /api/v1/users/{id}/deactivate`), and the cascade when an administrator deactivates the human who owns them. `ReactivateAgent` checks only that the caller owns the agent.

## Decisions

### D1. Password change and reset end AI apps; the change forgets browsers

In the existing transaction, both add:

```
DELETE FROM api_tokens WHERE id IN (SELECT token_id FROM mcp_oauth_grant WHERE user_id = ? AND revoked_at = 0 AND token_id <> '')
UPDATE mcp_oauth_grant SET revoked_at = ?, token_id = '' WHERE user_id = ? AND revoked_at = 0
```

and `ChangePassword` adds `DELETE FROM trusted_devices WHERE user_id = ?`. The audit events `password.changed` and `password.reset_completed` gain the number of grants revoked (additive attribute). The current session stays: the person is in front of it and just proved the old password.

Rejected: **also revoke personal API tokens** on a change. Tokens are created deliberately, often for scripts on other machines; "Sign out everywhere" is the explicit action for that, and the change screen can point to it.

### D2. Recording who deactivated

`user_status.deactivated_by TEXT NULL` (a SQL migration in `internal/store/migrations`). Every path that sets `deactivated_at` sets it: the acting administrator for user administration and for the cascade, the owning member for `DisableAgent`. Reactivation clears both columns. Rows deactivated before the migration have `NULL`.

### D3. Who may reactivate an agent

`ReactivateAgent(ownerID, agentID)` refuses with `ErrForbidden` (403 `forbidden`, "an administrator deactivated this agent account; ask the owner or an admin") when `deactivated_by` is not the owning member and the owning member is neither the owner nor an admin. `POST /api/v1/users/{id}/reactivate` is unchanged (owner and admins). A `NULL` `deactivated_by` counts as an administrator's: fail safe; the owner or an admin can lift it, and agent accounts are recent enough that few rows are affected.

The agent list JSON gains `deactivatedByAdmin: true` for such agents; the panel shows "Deactivated by an administrator" in place of the Reactivate button.

Rejected: **let the owning member reactivate after the cascade once they are reactivated themselves.** The administrator who deactivated the human may have done it because of what the agents did; reactivating the person should not silently re-enable their agents (the `agent-accounts` scenario already says it does not).

## Data model impact

One additive, nullable column (a SQL migration) `user_status.deactivated_by`. No op, no sync change; account state is server-side and devices are unaffected offline.

## Size impact

None: no dependency. Container image and runtime memory unchanged.

## Interface budget

The agent accounts panel replaces a button with a line of text in the same row for an administrator-deactivated agent: no new row, property, destination, scroll region or shortcut.

## Open questions

- Whether a password change should also offer, on the same screen, "Also sign out everywhere" (a checkbox) for people who want tokens revoked too. Left out to keep the screen as it is.
