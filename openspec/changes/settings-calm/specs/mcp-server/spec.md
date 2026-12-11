# Spec Delta

## ADDED Requirements

### Requirement: Summary and Connect dialog for external AI clients (MCP)
The Settings screen for external AI clients (MCP) SHALL separate server policy rows from personal access rows without nested bordered boxes. It SHALL show the endpoint and status with a "Connect a client" action that opens the stepped token and client-configuration flow in a modal dialog. Server toggles and token creation SHALL stay disabled offline with an offline notice.

#### Scenario: Connecting an MCP client via dialog
- **WHEN** a signed-in user clicks "Connect a client" while MCP is enabled
- **THEN** a modal dialog opens with the endpoint URL, token scope choice, one-time token reveal, and client-specific configuration snippet (Claude Desktop, Claude Code, Other)

#### Scenario: MCP controls remain disabled offline
- **WHEN** the device is offline on the External AI clients (MCP) page
- **THEN** the server switches, personal write switch, and "Connect a client" action are disabled and the offline notice is shown
