# Spec Delta: `agent-accounts`

## Purpose

Extends `agent-accounts` so an agent account can see and act on projectless tasks (`project_id = null`) assigned to it by its owner, without exposing the rest of the owner's Inbox or unassigned projectless tasks.

## MODIFIED Requirements

### Requirement: Task and comment capability ceiling
When authenticated as an agent account, MCP tools and agent REST routes SHALL allow reading and writing tasks and comments:
1. In shared projects the agent belongs to (respecting the owner's and owner-human's write switches and `agent-project-exclusion`); AND
2. On projectless tasks (`project_id = null`) owned by the agent's human owner **only** when the agent is currently assigned (`assignee_id == agent.user_id` or `agent.user_id` in `co_assignees`), respecting the owner's and owner-human's write switches.

All other projectless tasks (unassigned, or assigned only to the owner) SHALL remain invisible (`not_found`). Tagging or labeling a projectless task without assigning the agent SHALL NOT grant visibility. Only the task owner MAY assign or co-assign a projectless task to an agent account. The server SHALL refuse project creation, project deletion, workspace creation, membership changes, settings or credential routes, and creating or deleting projectless tasks outside the agent's assigned tasks.

#### Scenario: Agent writes a task or comment in its shared project
- **WHEN** an agent account calls a task or comment write tool on a shared project it belongs to while writes are enabled
- **THEN** the server applies the ops through the op log with device `agent:<token-id>` and author equal to the agent account's id

#### Scenario: Agent attempts to create a project
- **WHEN** an agent account calls `create_project` or `POST /api/v1/projects`
- **THEN** the server refuses with 403 `forbidden` (or matching MCP tool error) and writes no ops

#### Scenario: Project kept away from AI assistants stays hidden
- **WHEN** a shared project has "Keep away from AI assistants" enabled
- **THEN** an agent account that is a member of that project cannot see or write its tasks or comments, receiving `not_found`

#### Scenario: Agent sees only projectless tasks assigned to it
- **WHEN** Alice has projectless tasks T1 (unassigned), T2 (assigned to Alice), and T3 (assigned to her active agent "Triage", or with "Triage" in `co_assignees`)
- **THEN** `list_tasks` and `get_task` for "Triage" return T3 and return `not_found` for T1 and T2

#### Scenario: Unassigning a projectless task revokes visibility immediately
- **WHEN** Alice unassigns "Triage" from T3
- **THEN** "Triage" immediately receives `not_found` for T3 on its next read or write and any open A2A delegation for T3 is cancelled

### Requirement: Agent accounts settings UI
The web app SHALL let a signed-in human user view, create, rename, disable, reactivate, and delete their agent accounts and manage each agent's tokens and projects in Settings → AI → Agent accounts, and SHALL visually distinguish agent accounts from human accounts in member and assignee pickers. In addition to shared-project pickers, clients SHALL list the signed-in user's active (non-disabled) agent accounts—visibly distinguished as agents—in the assignee picker for projectless tasks (`project_id = null`) both online and offline from the cached directory, while omitting disabled agent accounts.

#### Scenario: Offline behavior in Settings
- **WHEN** the user opens Settings → AI assistants while offline
- **THEN** agent management actions are disabled with an offline notice, while cached member and assignee pickers continue to display agent names offline

#### Scenario: Offline assignee picker on a projectless task
- **WHEN** Alice opens a projectless task in Inbox while offline and opens the assignee picker
- **THEN** her cached active agent accounts appear with their agent badge and can be selected, while disabled agents are omitted
