# MCP OAuth: loopback redirects for local apps (Codex)

## Why

Command-line and desktop MCP clients sign in with OAuth through a loopback redirect (`http://127.0.0.1:<port>/…` or `http://[::1]:<port>/…`, RFC 8252 §7.3). Codex (CLI, IDE extension and the ChatGPT desktop app) is one of them: `codex mcp add opentodo --url https://<server>/mcp` then `codex mcp login opentodo`. `POST /oauth/register` currently accepts only the redirect addresses of the known connector platforms (Gemini, ChatGPT, Claude; `mcp-oauth-connector-redirects`), so that login fails and people have to paste an API token into a config file instead.

This matters for ChatGPT Plus users in particular: OpenAI allows custom MCP servers in ChatGPT chat only on Business and Enterprise/Edu, so Codex is their way to use OpenTodo with their OpenAI account. This advances the "MCP with real assistant clients" real-world verification in `ROADMAP.md`; it is issue #3319.

## What Changes

- Dynamic registration also accepts RFC 8252 §7.3 loopback redirects: `http://127.0.0.1` and `http://[::1]` with any port. The port is ignored when matching; the loopback host literal, path and query still match exactly. `http://localhost`, non-loopback `http`, `https` loopback addresses, user information, fragments, wildcards and malformed ports are refused with 400 `invalid_redirect_uri`.
- A registration is either one known connector platform's addresses or all loopback addresses, never a mix. Loopback registrations store the requested redirect addresses and create a public client: no client secret, `token_endpoint_auth_method: none`, scope `read`, and `client_secret` omitted from the registration answer.
- `/.well-known/oauth-authorization-server` also advertises `none` in `token_endpoint_auth_methods_supported`.
- A public loopback client authenticates at `/oauth/token` and `/oauth/revoke` with `client_id` alone; PKCE S256 remains required at authorize and exchange. Its refresh token rotates on every refresh and reuse detection applies as for every non-Google client. Confidential clients still have to send their secret.
- The consent screen, Connected apps and `MCP:` token name show a self-registered loopback client as `Local app on this computer`, never as a known connector platform; a different claimed name is still only quoted in the consent screen's secondary line. A client an owner creates in Settings is unchanged and still accepts only exact `https` custom addresses.
- Docs: `docs/mcp-oauth.md` (loopback address table, "Connecting Codex"), `docs/api.md`, `docs/mcp.md`, `docs/security/threat-model.md`, `docs/architecture.md`, and `docs/openapi.json`; changelog fragment `Added`.

Not **BREAKING**: no new environment variable, table, column, migration or op-log change. Existing platform and owner-created clients behave as before; a loopback registration simply gets a public client instead of a secret.

## Out of scope

- `http://localhost` and other loopback-range IPs such as `127.0.0.2`; RFC 8252 §7.3 names the two loopback IP literals `127.0.0.1` and `::1`.
- Loopback redirects for owner-created Settings clients (they stay exact `https`).
- Raising the dynamic registration limits or changing the reserved platform shares (`oauth-registration-slots`).
- Client ID Metadata Documents (CIMD), issuer identification in the authorization response (RFC 9207), or a new token type.

## Capabilities

### Modified Capabilities

- `mcp-server`: "Authorization-server metadata" advertises `none`; "Dynamic registration only for known connector platforms" becomes "Dynamic registration for connector platforms and loopback redirects"; "Authorize validates and redirects" adds port-agnostic loopback matching and rejection of non-loopback `http`; "Code exchange enforces PKCE" and "Revocation" accept public loopback clients by `client_id` alone; "A self-registered client is named after its platform" becomes "A self-registered client is named after its platform or as a local app".

## Impact

- `internal/mcpoauth` (`loopback.go`: validation, port-agnostic matching, `LocalAppName`, `Client.Loopback`, `Client.Public`; `CreateClient` skips the secret for loopback redirects; `Authenticate` accepts public clients; `AllowsRedirect`; `DisplayName`) and its tests.
- `internal/httpapi/mcp_oauth.go` (`handleOAuthRegister`, `handleOAuthAuthorizationServer`, `oauthClientCredentials` comment, consent info comments) and `mcp_oauth_loopback_test.go`.
- Docs and regenerated `docs/openapi.json` / embedded `openapi.json.gz`; changelog fragment.
- No dependency, no image size or memory effect, no screen change.
