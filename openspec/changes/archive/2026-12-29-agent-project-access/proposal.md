# Proposal

Written by franc3sc0 in pull request #3981 (issue #3780), adjusted to what was built.

## Why

An agent account sees only the projects it was added to one by one, so every new project has to be shared with each agent by hand, while AI apps tokens already see every project that is not kept away from AI assistants. AI apps tokens cannot be assigned tasks or get A2A work, so people who want an agent everywhere have to keep sharing (#3780).

## What Changes

- **All projects switch** in Settings → AI → Agent accounts → an agent → Projects: "All your projects in <workspace>", off by default, one per agent and workspace. With it on, the server keeps the agent as a member of every project of that workspace that the agent's owner owns or administers, now and later, unshared projects included, except projects kept away from AI assistants (or under one that is) and projects the agent is left out of.
- **Leave out**: with the switch on, the per-project switches of the panel leave a project out; in Share project…, an owner or admin of the project sees the agent with "workspace access" and can leave it out of that project alone.
- These memberships come from server-kept grants and show `via` "workspace-access" in the member list, like group grants; switching off removes them and keeps projects shared with the agent by hand.
- When the agent loses a project, its tasks there are unassigned, as when any member leaves, which also cancels its open A2A delegations there.
- Routes `GET`/`PUT /api/v1/agents/{id}/workspaces/{workspaceId}/access` and `PUT /api/v1/projects/{id}/agents/{agentId}/left-out`, full sign-in or full token only, refused on the demo, with audit events.

## Out of Scope

- Inbox and tasks without a project: a later change, since an Inbox task can only be assigned to its owner today.
- `ot agent run` (#2686), and agents of viewers or editors joining projects they do not own or administer.

## Capabilities

### Modified Capabilities
- `agent-accounts`: all projects of a workspace, leave out, revocation and the routes for them.

## Impact

- `internal/store/migrations` (three additive tables), `internal/sync` (grants recomputed into `project_members`), `internal/httpapi` (two routes, reconciliation after project writes), `internal/agenttools` (a hook after MCP writes), `internal/audit` (two events).
- `web/src/app` (Projects section of an agent, Share project…). No op schema change, no dependency, no new variable.
