# account-access Specification

## MODIFIED Requirements

### Requirement: Tokens limited to chosen workspaces
Creating an API token (Settings, `POST /api/v1/tokens`, `ot token create --limit-to`) SHALL accept an optional list of workspaces the person belongs to; without one the token covers all workspaces as before. The list SHALL be fixed for the token's life and shown in the token list. A restricted token SHALL read and change only the projects, tasks, sections, custom fields, notes, labels, views and automation rules of those workspaces and the reminders, comments, attachments and time entries of their tasks; anything else SHALL answer as not found. A create without a workspace or project SHALL land in the token's first workspace, and a create or move into another workspace SHALL be refused with 403 `token_restricted`. `GET /api/v1/me` SHALL be workspace-aware and SHALL answer a restricted token with only the user, the credential (`auth`), the encryption state, the minimum client version and the person's own preferences, leaving out everything that may describe other workspaces or the whole account. The routes of the person's apps (see your-apps) SHALL accept a restricted token, which SHALL read the list and change only its own entry in it. Every other route not declared workspace-aware, including `/api/v1/sync`, export, import, settings, members, workspace management, tokens and backups, SHALL refuse a restricted token with 403 `token_restricted`. An unknown workspace id at creation SHALL be refused with 400 `invalid_input`.

#### Scenario: Work only
- **WHEN** a person creates a `full` token limited to the workspace Work and lists tasks with it
- **THEN** only tasks of Work's projects and Work's Inbox are returned, and asking for a task of the workspace Home answers 404 `not_found`

#### Scenario: New task without a project
- **WHEN** the token creates a task with only a title
- **THEN** the task is in Work's Inbox, not the default workspace's

#### Scenario: Sync and export are closed
- **WHEN** the restricted token calls `POST /api/v1/sync` or the export
- **THEN** the response is 403 `token_restricted`

#### Scenario: A token without a restriction
- **WHEN** a token is created without workspaces
- **THEN** it covers every workspace, as before

#### Scenario: Who am I with a restricted token
- **WHEN** an `agent` token limited to Work calls `GET /api/v1/me`
- **THEN** the answer carries the user, the token's scope, the encryption state and the preferences, and no kept-away projects, closed list, attachment usage or MFA state
- **AND** `ot mcp --decrypt` with that token and a key unlocked earlier starts and decrypts only Work's items

#### Scenario: Its own entry among the person's apps
- **WHEN** the restricted token puts its app's address and then tries to change the person's favourites through `POST /api/v1/sync`
- **THEN** the address is stored, and the second write is refused and the favourites are unchanged
