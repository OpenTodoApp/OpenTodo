# Design

## Context

An agent account is a `users` row with an `agent_accounts` row naming its owner; it reaches only projects in `project_members`, with the member role. Group grants already show how the server keeps memberships it computes: grants in their own table, `recomputeProject` turns them into `project_members` rows with `via`. Projects kept away from AI assistants are refused to agents through `agenttools.Exclusions`, inherited from ancestors.

## Decisions

### D1. Grants recomputed like group grants
Three additive tables, server access state, never ops, each deleted with the agent's user:
- `agent_workspace_access(agent_id, workspace_id, updated_at)`: a row is the switch on.
- `agent_project_leave_outs(agent_id, project_id, set_by, created_at)`: left out by the agent's owner or by a project owner or admin.
- `agent_project_grants(project_id, agent_id, created_at)`: the projects the server keeps the agent in.

`wantedMembers` adds an agent from a grant, with the member role and `via` "workspace-access", only while the switch is on for the project's workspace, the project does not leave it out, and the agent's owner is owner or admin of it. So any recomputation (a lost role, a leave out) drops the membership at once; adding grants is the job of a reconciliation.

### D2. Reconciliation
After a sync push, a REST write or an MCP write that touches projects, after the switch, a leave out or the kept-away switch changes, the server recomputes the wanted grants of the owners concerned: switch on for the workspace, not left out, not kept away (with ancestors), and, for an unshared project, not archived and the owner's account not encrypted (an encrypted account cannot share). An unshared project is shared by its owner when it takes the grant, as sharing it by hand does; a created workspace takes the agent first, through the owner, since its directory is closed.

### D3. Who changes what

| Who | Switch and leave out in Settings | Leave out in Share project… |
| :--- | :--- | :--- |
| The agent's owner | yes | yes |
| Project owner or admin | no (404) | yes |
| Project editor or viewer | no (404) | no (403); they see the agent with "workspace access" |

### D4. Policy and revocation
Both routes use `signedIn.FullTokens().DemoDenied()`: agent and read tokens get 403 `insufficient_scope`, the demo refuses them. Losing access recomputes the project at once, so the next MCP, REST or sync check gives `not_found`; the agent's tasks in that project are unassigned, as for any member who leaves, and that unassignment cancels open A2A delegations (`a2a-dispatch`). Changes are audited as `agent.workspace_access` and `agent.left_out`.

### Budget
No op, no dependency, no new variable. The UI lives in the existing agent panel and Share project…: one switch row and one button.
