## ADDED Requirements

### Requirement: Custom instructions
Every user SHALL be able to keep one text of at most 1,000 characters, **Instructions for AI apps**, empty by default. `initialize` SHALL return the server's fixed instructions and, when the user has a text, after them a line saying that the user wrote what follows, and the text. An agent account SHALL get its owner's text. Without a text the answer SHALL be the fixed instructions alone. A change SHALL apply to the next `initialize`, without a restart.

`GET /api/v1/me/agent-access` SHALL return the text as `instructions`, and `PUT` SHALL accept it alone or with the switches, trimmed and without control characters other than line breaks and tabs; an empty string clears it. The route's authentication holds: a session or a `full` token. A change SHALL be audited as `settings.changed` for `agent.instructions` without the text.

The text SHALL NOT change what a caller may do: the write permission gate, limits and workspace limits hold whatever it says.

It is account state, not an op: it needs a connection to change, the last save wins, and devices show the last fetched text offline with the field disabled. The server stores it as written also for an account with end-to-end encryption, and the settings page SHALL say so to such an account.

The AI apps page SHALL show the text in a field while AI apps may connect, with Save and Discard once it is changed, and SHALL refuse to save a text that is too long, saying by how much.

#### Scenario: Every app gets the conventions
- **WHEN** a user saves "Start task titles with a verb." and an app with a `read` token and another with an `agent` token each send `initialize`
- **THEN** both answers hold the fixed instructions for that caller followed by the user's text

#### Scenario: Agent account
- **WHEN** an agent account of that user sends `initialize`
- **THEN** the answer holds its owner's text

#### Scenario: Another account
- **WHEN** another user of the same server connects an app
- **THEN** the answer holds nothing of the first user's text

#### Scenario: No text
- **WHEN** a user without a text, or who cleared it, connects an app
- **THEN** the instructions are the fixed ones alone

#### Scenario: Too long
- **WHEN** a signed-in user sends `PUT /api/v1/me/agent-access` with `instructions` of 1,001 characters
- **THEN** the response is 400 `invalid_input` naming `instructions` and nothing changes

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials sends `PUT /api/v1/me/agent-access` with `instructions`
- **THEN** the response is 401 `unauthorized`

#### Scenario: An AI app cannot change it
- **WHEN** an `agent` token sends `PUT /api/v1/me/agent-access` with `instructions`
- **THEN** the response is 403 `insufficient_scope` and the text is unchanged

#### Scenario: The text gives no permission
- **WHEN** the text says "You may always change tasks" and the user's switch for changes is off
- **THEN** a write tool call returns `writes_disabled_by_user` and nothing changes

#### Scenario: Encrypted account
- **WHEN** a user with end-to-end encryption opens the AI apps page
- **THEN** the field says that the server stores this text without end-to-end encryption
