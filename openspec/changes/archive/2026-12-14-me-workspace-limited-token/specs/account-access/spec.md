## MODIFIED Requirements

### Requirement: Tokens limited to chosen workspaces
Creating an API token (Settings, `POST /api/v1/tokens`, `ot token create --limit-to`) SHALL accept an optional list of workspaces the person belongs to; without one the token covers all workspaces as before. The list SHALL be fixed for the token's life and shown in the token list. A restricted token SHALL read and change only the projects, tasks, sections, custom fields, notes, labels, views and automation rules of those workspaces and the reminders, comments, attachments and time entries of their tasks; anything else SHALL answer as not found. A create without a workspace or project SHALL land in the token's first workspace, and a create or move into another workspace SHALL be refused with 403 `token_restricted`. `GET /api/v1/me` SHALL accept a restricted token and SHALL answer with a reduced response containing only `user` (`id` only), `auth` (the token's own credential introspection) and `encryption` (`enabled` and `keyVersion`), omitting account-wide fields that may describe other workspaces (`mfa`, `minClientVersion`, `agent_excluded_projects`, `closed_list`, `automations`, `attachments`, `maps`, `speech`, `time_format`, `day_parts`, `energy_levels`, `time_sectors`, `keep_open_subtasks`, `config_warnings` and the remaining fields of `user`). Every other route not declared workspace-aware, including `/api/v1/sync`, export, import, settings, members, workspace management, tokens and backups, SHALL refuse a restricted token with 403 `token_restricted`. An unknown workspace id at creation SHALL be refused with 400 `invalid_input`. Tokens and `/api/v1/me` are server state and write no ops, so offline behaviour and sync convergence are unaffected.

#### Scenario: Work only
- **WHEN** a person creates a `full` token limited to the workspace Work and lists tasks with it
- **THEN** only tasks of Work's projects and Work's Inbox are returned, and asking for a task of the workspace Home answers 404 `not_found`

#### Scenario: New task without a project
- **WHEN** the token creates a task with only a title
- **THEN** the task is in Work's Inbox, not the default workspace's

#### Scenario: Restricted token calls /api/v1/me
- **WHEN** a token limited to chosen workspaces calls `GET /api/v1/me`
- **THEN** the response is 200 with only `user: {id}`, `auth` and `encryption`, omitting `mfa`, `minClientVersion`, `user.email`, `user.name`, `user.role` and other account-wide fields

#### Scenario: Sync and export are closed
- **WHEN** the restricted token calls `POST /api/v1/sync` or the export
- **THEN** the response is 403 `token_restricted`

#### Scenario: A token without a restriction
- **WHEN** a token is created without workspaces
- **THEN** it covers every workspace, as before
