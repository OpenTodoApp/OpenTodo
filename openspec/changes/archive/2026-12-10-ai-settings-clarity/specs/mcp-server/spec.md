## MODIFIED Requirements

### Requirement: Settings screen for assistants
The AI apps page (Settings → AI → AI apps) SHALL let the owner switch "AI apps may connect" (the endpoint) and "AI may change tasks" (assistant writes) on or off, in a group "For everyone on this server" at the bottom of the page, after the viewer's own settings. It SHALL let every user:
- see the endpoint URL;
- see and change their own switch "Let AI apps and agents change my tasks" through the What AI may do line (ai-settings);
- create a `read` token (preselected) or, when writes are allowed, an `agent` token, each shown once.

It SHALL work with the keyboard and show the last fetched state offline with actions disabled. Connecting an app SHALL be presented as three numbered steps in a dialog:
1. "Endpoint": the URL in a monospace field with Copy.
2. "Token": a choice between "Read only" (preselected) and, when writes are allowed, "Can make changes", each with one line saying what the app may do. A "Create token" button shows the token once in a monospace box with Copy.
3. "Add it to your app": instructions in tabs per client (Claude Desktop, Claude Code, other MCP clients) with a configuration snippet that already holds the endpoint and, right after creation, the token.

A user who cannot connect yet SHALL see one sentence saying why instead of the steps. The page SHALL NOT carry a "How connected apps work" guide.

#### Scenario: Create a read token for an assistant
- **WHEN** a user creates a token from the AI apps page without choosing otherwise
- **THEN** the token is created with scope `read`, shown once with a copy action, and appears in the token list labelled read-only

#### Scenario: Member sees status only
- **WHEN** a member opens the page while the owner has not let AI apps connect
- **THEN** the What AI may do line reads "Nothing", says the server owner has not turned it on, and offers no toggle

#### Scenario: Agent token offered only when writes are allowed
- **WHEN** the owner has allowed changes and the user has switched on "Let AI apps and agents change my tasks"
- **THEN** the connect dialog offers "Can make changes", which creates an `agent` token labelled "AI app"

#### Scenario: Offline
- **WHEN** the device is offline and the user opens the page
- **THEN** the switches show their last fetched state and every action is disabled with a note that a connection is needed

#### Scenario: Three steps
- **WHEN** a user whose owner has let AI apps connect opens Connect an app
- **THEN** the dialog shows Endpoint with Copy, Token with Read only preselected and Create token, and the client tabs, in that order, numbered 1 to 3
