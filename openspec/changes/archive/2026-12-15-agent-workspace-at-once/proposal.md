# Proposal

## Why

The owner of an agent account cannot add it to a workspace they created (#2993). Switching the agent on for a project of that workspace answers 409 `not_in_workspace`, the workspace's members take only an address, and adding the agent's address makes an invitation the agent, which has no sign-in, can never accept.

## What Changes

- An agent account named by its owner is added at once, by address or by id, to a workspace as to a project; the workspace members route takes `userId` for one's own agent only. An open invitation for someone just added is removed.
- Switching one's own agent on for a project of a created workspace the caller owns or administers adds the agent to that workspace as a `member` first.

Unchanged: someone else's agent stays `user_not_found`; a caller who does not manage the workspace still gets `not_in_workspace`; the agent's role ceiling. No new op field, setting, screen or dependency.

Roadmap: none; fixes GitHub issue #2993.

## Capabilities

### Modified Capabilities

- `workspaces`: one's own agent account joins at once.

## Impact

- `internal/httpapi/workspaces.go`, `sharing.go`, `memberinvitations.go`, `internal/sync/grants.go`, `docs/mcp.md`, the OpenAPI description and tests.
