# Design

## Context

`mcp-oauth-connector-redirects` confines dynamic registration to the redirect addresses of Gemini, ChatGPT and Claude, all of one platform, because registering is anonymous and must never let an arbitrary site collect a code. That list is the only path into `POST /oauth/register`, so Codex and other local MCP clients that redirect to a loopback server on the person's computer cannot sign in.

RFC 8252 §7.3 defines the loopback redirect for native apps: the `http` scheme, either loopback IP literal `127.0.0.1` or `[::1]`, and any port the app obtains for the request. RFC 8252 §8.1 lets the authorization server ignore the port when matching a loopback redirect; everything else still matches exactly. Such a client is a public client: it cannot keep a secret, so PKCE is what binds the code to the app that requested it.

## Decisions

### D1 — Validation and matching live in one loopback module

`internal/mcpoauth/loopback.go` validates a loopback redirect: `http://`, host exactly `127.0.0.1` or `[::1]` (bracketed for IPv6), an optional numeric port in 1–65535, no user information, fragment, wildcard, backslash, white space or control characters, at most 2,000 characters. `http://localhost`, any other loopback-range IP, non-loopback `http`, `https` loopback addresses and malformed ports are refused. `AllowsRedirect` treats a stored loopback entry like a platform prefix: it matches only loopback-to-loopback with the same host literal, path and query, ignoring the port. Every other stored entry still matches only itself.

### D2 — Loopback registration creates a public client

`handleOAuthRegister` classifies a request as a known platform (all addresses of one platform), a loopback registration (all addresses valid loopback, at most ten), or neither. A mix of platform, loopback or custom addresses is refused with 400 `invalid_redirect_uri`, as is every non-loopback `http` address. A loopback registration stores the requested (cleaned) addresses, defaults the stored name to `Local app on this computer`, and creates a public client: no secret is generated or stored, the response omits `client_secret` and answers `token_endpoint_auth_method: "none"`, and the scope stays `read`. The existing rate limit, stale pruning and 200-client cap apply unchanged.

Why derive the public client from the redirect list instead of a new column: `mcp_oauth_client.secret_hash` is already empty for a client that authenticates with PKCE alone (the dependency-free schema comment for migration 0057 anticipated it), and `RotatesRefresh` and `DisplayName` are already derived from stored redirect addresses. No migration, table or op is needed.

### D3 — Public client authentication

`Client.Public()` is true only for a non-built-in client whose secret is unset and whose every redirect address is loopback. `Store.CreateClient` skips secret generation for those addresses and returns an empty secret. `Store.Authenticate` returns a public client on its client id alone, with PKCE still verified at the code exchange; a confidential client without its secret, and the built-in app client, still get 401 `invalid_client`. The token and revocation handlers already share `oauthClientCredentials`, so both accept public clients without a secret and keep requiring a secret for confidential ones. `token_endpoint_auth_methods_supported` in the RFC 8414 metadata gains `none`. Refresh tokens for loopback clients rotate like any non-Google client, and reuse detection revokes the grant.

Rejected alternative: requiring a secret even for loopback clients. RFC 8252 treats native apps as public clients because any secret shipped in or near them is not secret, and Codex sends no `client_secret`; requiring one would break the login this change exists for.

### D4 — Naming

`Client.DisplayName()` returns `Local app on this computer` for a dynamic client whose stored redirects are loopback, before the platform derivation. The consent screen therefore asks to connect a local app, never Gemini/ChatGPT/Claude; `ClaimedName()` still returns a different stored name only for the quoted secondary line. Connected apps and `MCP:` token names use the same display name. Owner-created clients keep their name and custom redirects stay exact `https`.

## Data model impact

None: no column, table, migration or op. Loopback clients use the existing empty `secret_hash` convention; existing platform and owner clients are unchanged. Offline behaviour and convergence are unaffected because OAuth clients and grants are server state.

## Size impact

No dependency. A few kilobytes of Go and tests; no effect on the container image, runtime memory or the web first-load budget.

## Interface budget

No screen or layout change: the existing consent screen already renders the server's `client.name`, and the loopback label needs no new web string or setting.

## Risks

- A provider changes its scheme away from loopback or uses `localhost`; those addresses stay refused and an owner can still create an exact `https` client in Settings.
- `127.0.0.1` and `::1` are host-local only; a loopback redirect cannot receive a code intended for another machine.
- Public clients rely on PKCE; the server already requires S256 for every authorize and exchange, so a leaked code alone cannot be exchanged.
