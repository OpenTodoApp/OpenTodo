## RENAMED Requirements

- FROM: `### Requirement: Dynamic registration only for known connector platforms`
- TO: `### Requirement: Dynamic registration for connector platforms and loopback redirects`
- FROM: `### Requirement: A self-registered client is named after its platform`
- TO: `### Requirement: A self-registered client is named after its platform or as a local app`

## MODIFIED Requirements

### Requirement: Authorization-server metadata

The server SHALL serve `GET /.well-known/oauth-authorization-server` with `issuer`, `authorization_endpoint`, `token_endpoint`, `registration_endpoint`, `revocation_endpoint`, `response_types_supported` containing `code`, `grant_types_supported` containing `authorization_code` and `refresh_token`, `code_challenge_methods_supported` `["S256"]`, `scopes_supported` and `token_endpoint_auth_methods_supported` containing `client_secret_post`, `client_secret_basic` and `none`. It SHALL be anonymous and SHALL answer 404 while MCP is off.

#### Scenario: The metadata names the flow

- **WHEN** a client reads the authorization-server document
- **THEN** the authorize, token, registration and revocation endpoints are absolute addresses under the server's origin

#### Scenario: Public clients are advertised

- **WHEN** a client reads the authorization-server document on a server with MCP enabled
- **THEN** `token_endpoint_auth_methods_supported` contains `none` beside `client_secret_post` and `client_secret_basic`

### Requirement: Dynamic registration for connector platforms and loopback redirects

`POST /oauth/register` SHALL implement RFC 7591 for redirect addresses of one known AI connector platform or for RFC 8252 §7.3 loopback redirects. The known connector platforms are: Google's `oauth-redirect`, `oauth-redirect-sandbox` and `oauth-redirect-test` `.googleusercontent.com` under `/r/` and `/a/`; ChatGPT's `https://chatgpt.com/connector_platform_oauth_redirect` and `https://chatgpt.com/connector/oauth/` followed by one segment; Claude's `https://claude.ai/api/mcp/auth_callback` and `https://claude.com/api/mcp/auth_callback`. A platform registration SHALL store that platform's redirect addresses, SHALL issue a confidential client with scope `read`, and SHALL refuse every other address, and a mix of platforms, with 400 `invalid_redirect_uri`.

A loopback registration SHALL contain only loopback addresses, at most ten: `http://127.0.0.1` or `http://[::1]` with any port and optional path and query, without user information, fragment, wildcard, backslash, white space or control characters and at most 2,000 characters each. It SHALL store the requested addresses and SHALL issue a public client with scope `read`, no secret, `client_secret` omitted from the answer and `token_endpoint_auth_method` `none`. It SHALL refuse `http://localhost`, every other host and scheme including `https` loopback, every non-loopback `http` address, malformed ports, and a mix of loopback with platform or custom addresses with 400 `invalid_redirect_uri`. Registration SHALL be limited to five a minute per client address, SHALL remove dynamic clients nobody authorized within a day, and SHALL refuse with 503 while 200 dynamic clients remain. As RFC 7591 section 2 requires, it SHALL ignore client metadata it does not use (`grant_types`, `response_types`, `token_endpoint_auth_method` and any other), never refuse it.

#### Scenario: A foreign redirect is refused

- **WHEN** an anonymous caller registers `https://evil.example/cb`
- **THEN** the response is 400 `invalid_redirect_uri` and no client is created

#### Scenario: A look-alike address is refused

- **WHEN** an anonymous caller registers `https://chatgpt.com.evil.example/connector_platform_oauth_redirect`, `https://claude.ai/api/mcp/auth_callback/x` or `https://chatgpt.com/connector/oauth/a/b`
- **THEN** the response is 400 `invalid_redirect_uri` and no client is created

#### Scenario: Registration is rate limited

- **WHEN** one address registers a sixth client within a minute
- **THEN** the response is 429 `rate_limited` and no client is created

#### Scenario: A Google connector registers

- **WHEN** an anonymous caller registers `https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-123`
- **THEN** the response is 201 with a client id, a secret and scope `read`

#### Scenario: ChatGPT and Claude register

- **WHEN** an anonymous caller registers `https://chatgpt.com/connector/oauth/abc123`, or `https://claude.ai/api/mcp/auth_callback`
- **THEN** the response is 201 with a client id, a secret and scope `read`, and the client can complete the authorization with that address

#### Scenario: Standard metadata is ignored

- **WHEN** Claude registers its redirect address with `grant_types`, `response_types` and `token_endpoint_auth_method`
- **THEN** the response is 201 with a client, as without them

#### Scenario: A local app registers on a loopback redirect

- **WHEN** an anonymous caller registers `http://127.0.0.1:8123/callback` or `http://[::1]:8123/callback`
- **THEN** the response is 201 with a client id, `token_endpoint_auth_method` `none`, no `client_secret` and scope `read`, and the client can complete the authorization with the same path on another port and no secret

#### Scenario: Non-loopback http is refused

- **WHEN** an anonymous caller registers `http://localhost:8123/callback`, `http://192.168.2.10:8123/callback`, `http://example.com/callback` or `https://127.0.0.1:8123/callback`
- **THEN** the response is 400 `invalid_redirect_uri` and no client is created

#### Scenario: Loopback cannot be mixed with another address

- **WHEN** an anonymous caller registers `http://127.0.0.1:8123/callback` together with `https://claude.ai/api/mcp/auth_callback` or `https://assistant.example/cb`
- **THEN** the response is 400 `invalid_redirect_uri` and no client is created

### Requirement: Authorize validates and redirects

The authorize step and the consent calls SHALL validate the client, the registered `redirect_uri`, `response_type=code` and `code_challenge_method=S256`, answering 400 without a `Location` when the client or address is wrong. A registered address SHALL match only itself, except a known platform's prefix, which SHALL match that prefix followed by exactly one segment that is not empty, `.` or `..` and holds no `/`, `\`, `?`, `#`, `%`, white space or control character, and except a stored loopback redirect, which SHALL match the same `127.0.0.1` or `[::1]` host literal, path and query on any port and nothing else. The code's scope SHALL be the client's own: the request neither widens nor narrows it.

#### Scenario: An agent client stays writable

- **WHEN** an `agent` client authorizes with `scope=read` because that is the first scope the metadata lists
- **THEN** the code carries `agent` and the token response reports `agent`

#### Scenario: An unknown redirect is not redirected to

- **WHEN** the `redirect_uri` is not registered for the client
- **THEN** the response is 400 and carries no `Location` header

#### Scenario: A stored address ending in a slash is not a prefix

- **WHEN** a client registered `https://assistant.example/cb/` and the request names `https://assistant.example/cb/other`
- **THEN** the response is 400 and carries no `Location` header

#### Scenario: A loopback app uses another port

- **WHEN** a client registered `http://127.0.0.1:8123/callback` and the authorize request names `http://127.0.0.1:9321/callback`
- **THEN** the request is accepted with its `redirect_uri`

#### Scenario: A loopback look-alike is refused

- **WHEN** a client registered `http://127.0.0.1:8123/callback` and the request names `http://localhost:9321/callback`, `https://127.0.0.1:9321/callback`, `http://[::1]:9321/callback`, `http://127.0.0.1:9321/other` or `http://127.0.0.1:9321/callback?x=1`
- **THEN** the response is 400 and carries no `Location` header

### Requirement: Code exchange enforces PKCE

`POST /oauth/token` SHALL accept `authorization_code` with `code_verifier`; it SHALL authenticate a confidential client with `client_secret_post` or `client_secret_basic` and a public loopback client by `client_id` alone without a secret, SHALL verify the S256 challenge and the exact registered redirect address, and SHALL mint an OpenTodo API token of the granted scope. A confidential client without its secret or with a wrong secret SHALL be refused with 401 `invalid_client`.

#### Scenario: PKCE is enforced

- **WHEN** the token request sends a verifier that does not match the challenge
- **THEN** the response is 400 `invalid_grant` and no token is minted

#### Scenario: A public loopback client exchanges without a secret

- **WHEN** a loopback client sends its authorization code, `redirect_uri` and `code_verifier` with `client_id` alone
- **THEN** the response is 200 with an access token, a refresh token and scope `read`

#### Scenario: A confidential client still needs its secret

- **WHEN** a platform or owner-created client sends its authorization code, `redirect_uri`, `client_id` and `code_verifier` without `client_secret`
- **THEN** the response is 401 `invalid_client` and no token is minted

#### Scenario: A code is bound to the redirect address used

- **WHEN** a public loopback client exchanges a code issued for `http://127.0.0.1:9321/callback` naming `http://127.0.0.1:9322/callback`
- **THEN** the response is 400 `invalid_grant` and no token is minted

### Requirement: Revocation

`POST /oauth/revoke` SHALL authenticate the client as the token endpoint does (a confidential client with its secret, a public loopback client by `client_id` alone), SHALL accept that client's refresh token or the access token one of its grants holds, revoke the grant and its access token, and answer 200 for any other token without changing it, including another client's tokens and ordinary API tokens. Deleting a client SHALL cut off every grant issued for it in one transaction.

#### Scenario: Revoking a grant

- **WHEN** the client posts its refresh token to `/oauth/revoke`
- **THEN** that refresh token and its access token are refused afterwards

#### Scenario: Revoke needs the client

- **WHEN** a caller posts a token to `/oauth/revoke` without the client's id and secret
- **THEN** the response is 401 `invalid_client` and nothing is revoked

#### Scenario: A public loopback client revokes by client id

- **WHEN** a loopback client posts its refresh token to `/oauth/revoke` with `client_id` alone
- **THEN** the response is 200 and that refresh token is refused afterwards

#### Scenario: Revoke leaves other tokens alone

- **WHEN** a client posts a personal API token or another client's token to `/oauth/revoke`
- **THEN** the response is 200 and that token keeps working

#### Scenario: Deleting the client cuts the grant off

- **WHEN** the owner deletes the client a grant was issued for
- **THEN** its access token and refresh token are refused afterwards

### Requirement: A self-registered client is named after its platform or as a local app

A client created by anonymous dynamic registration SHALL be shown to people under the name of the connector platform its registered redirect addresses belong to (Gemini, ChatGPT, Claude), under `Local app on this computer` when every registered address is an RFC 8252 loopback redirect, or under the host of its first address when they belong to no single platform, and never under the name the registrant chose. This name SHALL be the client's `name` in `GET /api/v1/me/mcp-consent`, the `clientName` in `GET /api/v1/me/oauth-grants` and the client part of its access tokens' name (`MCP: <name>`). The consent answer SHALL carry the chosen name separately as `claimedName` when it differs, and the consent screen SHALL show it only quoted in its secondary line. A client an owner created in Settings SHALL keep the name the owner gave it, with an empty `claimedName`. Both endpoints keep their existing authentication: a browser session for the consent, a signed-in session or full token for the grants list.

#### Scenario: A registrant cannot name itself on the consent screen

- **WHEN** a client registers itself with `client_name` "OpenTodo Official Backup" and Google's redirect address, and a signed-in person opens its authorize link
- **THEN** the consent screen asks "Connect Gemini to your account?", tells the person to allow it only if they started connecting Gemini just now, and shows "OpenTodo Official Backup" only quoted as the name the app registered itself with

#### Scenario: Connected apps and tokens show the platform

- **WHEN** the person allows that client and it exchanges the code
- **THEN** Connected apps lists it as "Gemini" and the access token is named `MCP: Gemini`, and neither carries the claimed name

#### Scenario: A loopback client is a local app on this computer

- **WHEN** a client registers `http://127.0.0.1:8123/callback` with `client_name` "Gemini", and a signed-in person opens its authorize link
- **THEN** the consent screen asks "Connect Local app on this computer to your account?" and shows "Gemini" only quoted as the name the app registered itself with, and after Allow Connected apps and the token name say `Local app on this computer`

#### Scenario: An owner's client keeps its name

- **WHEN** an owner creates a client named "Team assistant" in Settings and a person opens its authorize link
- **THEN** the consent screen names "Team assistant" and `claimedName` is empty

#### Scenario: An invalid authorize request is still refused

- **WHEN** the consent request names a redirect the client did not register
- **THEN** `GET /api/v1/me/mcp-consent` answers 400 and names no client
