## ADDED Requirements

### Requirement: Access to all projects of a workspace
For each agent account and workspace, the server SHALL keep an "all projects" switch, off by default, and a set of projects the agent is left out of, as server access state that is never an op. Only the agent's owner SHALL read or change them, through Settings → AI → Agent accounts or `GET`/`PUT /api/v1/agents/{id}/workspaces/{workspaceId}/access`. These routes SHALL take a full sign-in or a full API token, refuse agent and read tokens with 403 `insufficient_scope`, and be refused on the demo.

#### Scenario: Off by default
- **WHEN** a user creates an agent account
- **THEN** the switch is off in every workspace and the agent reaches only the projects shared with it

#### Scenario: Someone else's agent
- **WHEN** a user who does not own the agent calls the access route, a workspace owner or admin included
- **THEN** the server answers 404 `not_found` and changes nothing

#### Scenario: Agent or read token
- **WHEN** a request with an agent or read token calls the access route
- **THEN** the server answers 403 `insufficient_scope` and changes nothing

#### Scenario: Malformed body
- **WHEN** the owner sends a body without `allProjects`, with an unknown field, or leaving out a project that is not theirs in that workspace
- **THEN** the server answers 400 `invalid_input` and changes nothing

### Requirement: Memberships kept by the server
While the switch is on for an agent and a workspace, the server SHALL keep the agent as a member, with the member role and `via` "workspace-access", of every project of that workspace, existing or created later, where the agent's owner is owner or admin, unless the project or one of its ancestors is kept away from AI assistants, or the agent is left out of it. Keeping a project away from AI assistants SHALL win over it.

#### Scenario: Existing and new projects
- **WHEN** Alice switches on all projects for her agent in "Work", where she owns "Q1", administers "Ops" and edits "Design", and later creates "Q2"
- **THEN** the agent is a member of "Q1", "Ops" and "Q2" with `via` "workspace-access", and not of "Design"

#### Scenario: Kept away wins
- **WHEN** "Ops" or its parent project is kept away from AI assistants
- **THEN** the agent is not a member of "Ops" and gets `not_found` there, with the switch on

#### Scenario: A lost role
- **WHEN** Alice stops being owner or admin of "Ops"
- **THEN** the agent stops being a member of "Ops" at once

### Requirement: Unshared projects and hand shares
With the switch on, an unshared project of the owner SHALL be included unless it is archived or the owner's account is encrypted; including it shares it, as adding a member by hand does. Projects shared with the agent by hand SHALL stay separate from these memberships and SHALL NOT be removed by them.

#### Scenario: An archived unshared project
- **WHEN** Alice's unshared project "Old" is archived and her switch is on
- **THEN** the agent is not a member of "Old" and "Old" stays unshared

### Requirement: Leaving an agent out of a project
An owner or admin of a project, and the agent's owner, SHALL be able to leave an agent that reaches the project through workspace access out of that project, and take it back, with `PUT /api/v1/projects/{id}/agents/{agentId}/left-out`, without changing other projects or other AI assistants. Every member of the project SHALL see such an agent in Share project… marked "workspace access"; editors and viewers SHALL get 403 when they try to leave it out.

#### Scenario: A project admin leaves an agent out
- **WHEN** Bob, admin of "Ops", leaves Alice's agent out in Share project…
- **THEN** the agent stops being a member of "Ops", stays in Alice's other projects of "Work", and other AI assistants of "Ops" are unchanged

#### Scenario: An agent not there through workspace access
- **WHEN** the route names an agent that does not reach the project through workspace access and is not left out of it
- **THEN** the server answers 404 and changes nothing

### Requirement: Revocation and audit
Switching off, leaving out, keeping away or losing a role SHALL take effect at once: the next MCP, REST or sync request of the agent gets `not_found` for the project, and projects shared with the agent by hand stay. The agent's tasks in a project it leaves SHALL be unassigned, as for any member who leaves, which cancels its open A2A delegations there. Changes to the switch and to leave outs SHALL be recorded in the audit log. Changing them SHALL need a connection.

#### Scenario: Switching off keeps a hand share
- **WHEN** Alice shared "A" with her agent by hand, switched on all projects (reaching "B") and switches it off
- **THEN** the agent stays a member of "A" and gets `not_found` for "B"
