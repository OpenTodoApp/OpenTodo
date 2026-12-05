## ADDED Requirements

### Requirement: A self-registered client is named after its platform

A client created by anonymous dynamic registration SHALL be shown to people under the name of the connector platform its registered redirect addresses belong to (Gemini, ChatGPT, Claude), or the host of its first address when they belong to no single platform, and never under the name the registrant chose. This name SHALL be the client's `name` in `GET /api/v1/me/mcp-consent`, the `clientName` in `GET /api/v1/me/oauth-grants` and the client part of its access tokens' name (`MCP: <name>`). The consent answer SHALL carry the chosen name separately as `claimedName` when it differs, and the consent screen SHALL show it only quoted in its secondary line. A client an owner created in Settings SHALL keep the name the owner gave it, with an empty `claimedName`. Both endpoints keep their existing authentication: a browser session for the consent, a signed-in session or full token for the grants list.

#### Scenario: A registrant cannot name itself on the consent screen

- **WHEN** a client registers itself with `client_name` "OpenTodo Official Backup" and Google's redirect address, and a signed-in person opens its authorize link
- **THEN** the consent screen asks "Connect Gemini to your account?", tells the person to allow it only if they started connecting Gemini just now, and shows "OpenTodo Official Backup" only quoted as the name the app registered itself with

#### Scenario: Connected apps and tokens show the platform

- **WHEN** the person allows that client and it exchanges the code
- **THEN** Connected apps lists it as "Gemini" and the access token is named `MCP: Gemini`, and neither carries the claimed name

#### Scenario: An owner's client keeps its name

- **WHEN** an owner creates a client named "Team assistant" in Settings and a person opens its authorize link
- **THEN** the consent screen names "Team assistant" and `claimedName` is empty

#### Scenario: An invalid authorize request is still refused

- **WHEN** the consent request names a redirect the client did not register
- **THEN** `GET /api/v1/me/mcp-consent` answers 400 and names no client
