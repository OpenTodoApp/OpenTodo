# Design

## D1. The identity comes from the verified redirect, on the server

`mcpoauth.Client.DisplayName()` returns the stored name for a client an owner created, and for a self-registered (`dynamic`) one the name of the platform every stored redirect entry belongs to. Registration already accepts only one platform's addresses and stores that platform's whole registration list, so the derivation is exact for every client registered since `mcp-oauth-connector-redirects`. Older rows whose addresses match no single platform fall back to the host of the first address, which is still something the registrant could not choose freely without controlling that host. `ClaimedName()` is the stored name of a dynamic client when it differs from the display name, and empty otherwise.

Deriving on read, not rewriting at registration, keeps existing rows correct without a migration and keeps the registrant's name available for the owner's audit list.

Alternatives weighed:
- Drop the claimed name entirely. Simpler, but a person who runs two connectors on one platform loses the only hint telling them apart; quoted in the secondary line it informs without being the identity.
- Require the authorize request to be started in this browser. It would need state tying the platform's redirect to a browser session OpenTodo never sees; out of scope.

## D2. Where the name is shown

- `GET /api/v1/me/mcp-consent` answers `client.name` = display name and `client.claimedName` (empty for owner-made clients). The screen keeps its layout; its secondary line quotes the claimed name when present. The existing warning "Only allow this if you started connecting {client} yourself just now" now names the platform, which is the clear instruction the threat needs.
- `GET /api/v1/me/oauth-grants` answers `clientName` = display name.
- Access tokens are named `MCP: <display name>`.
- The owner's client list is unchanged (see the proposal's scope).

## Data model

None. No new column, no op-log field, no migration.

## Interface budget

The consent dialog keeps its three lines and two buttons; one string gains a quoted name. No new chrome, properties, scroll regions or shortcuts. No dependency, no image size or memory effect.
