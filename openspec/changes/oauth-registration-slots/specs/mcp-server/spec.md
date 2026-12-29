# Spec Delta

## MODIFIED Requirements

### Requirement: Dynamic registration for connector platforms and loopback redirects

`POST /oauth/register` SHALL implement RFC 7591 for redirect addresses of one known AI connector platform or for RFC 8252 §7.3 loopback redirects. The known connector platforms are: Google's `oauth-redirect`, `oauth-redirect-sandbox` and `oauth-redirect-test` `.googleusercontent.com` under `/r/` and `/a/`; ChatGPT's `https://chatgpt.com/connector_platform_oauth_redirect` and `https://chatgpt.com/connector/oauth/` followed by one segment; Claude's `https://claude.ai/api/mcp/auth_callback` and `https://claude.com/api/mcp/auth_callback`. A platform registration SHALL store that platform's redirect addresses, SHALL issue a confidential client with scope `read`, and SHALL refuse every other address, and a mix of platforms, with 400 `invalid_redirect_uri`.

A loopback registration SHALL contain only loopback addresses, at most ten: `http://127.0.0.1` or `http://[::1]` with any port and optional path and query, without user information, fragment, wildcard, backslash, white space or control characters and at most 2,000 characters each. It SHALL store the requested addresses and SHALL issue a public client with scope `read`, no secret, `client_secret` omitted from the answer and `token_endpoint_auth_method` `none`. It SHALL refuse `http://localhost`, every other host and scheme including `https` loopback, every non-loopback `http` address, malformed ports, and a mix of loopback with platform or custom addresses with 400 `invalid_redirect_uri`. As RFC 7591 section 2 requires, it SHALL ignore client metadata it does not use (`grant_types`, `response_types`, `token_endpoint_auth_method` and any other), never refuse it.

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

#### Scenario: Mixed platforms are refused

- **WHEN** an anonymous caller registers `https://claude.ai/api/mcp/auth_callback` together with `https://chatgpt.com/connector_platform_oauth_redirect`
- **THEN** the response is 400 `invalid_redirect_uri` and no client is created

## ADDED Requirements

### Requirement: Dynamic registration slots

Registration SHALL be limited to five a minute per client address and SHALL remove dynamic clients nobody authorized within a day. At most 200 dynamic clients SHALL exist; each known platform SHALL have a reserved share of 200 divided by the number of platforms, rounded down. When 200 exist, a registration SHALL first remove the oldest removable client, then register, and SHALL answer 503 `temporarily_unavailable` only when none is removable. Clients are server state, not synced.

#### Scenario: A full table makes room

- **WHEN** 200 dynamic clients exist, the oldest of them a Claude client nobody authorized, and Claude registers again
- **THEN** that oldest client is removed, the response is 201 with a new client, and `mcp_oauth.client_deleted` is recorded with reason `evicted`

#### Scenario: Nothing removable

- **WHEN** 200 dynamic clients exist and every one of them has been authorized
- **THEN** the response is 503 `temporarily_unavailable` and no client is removed or created

### Requirement: Which dynamic client a registration may remove

A registration SHALL only remove a dynamic client that never completed an authorization (no grant, revoked ones included) and holds no unexpired authorization code. It SHALL be of the registering platform, or of another platform that holds more dynamic clients than its share; a platform at or under its share SHALL lose no client to another platform's registration. Clients the owner created SHALL never be removed this way.

#### Scenario: Another platform's share is kept

- **WHEN** 200 dynamic clients exist, 66 of them Gemini clients nobody authorized and older than all the others, and ChatGPT registers
- **THEN** a ChatGPT or Claude client is removed, never a Gemini one, and Gemini still holds 66

#### Scenario: Authorized client stays

- **WHEN** the oldest dynamic client was authorized once and its grant later revoked, and a registration needs room
- **THEN** that client stays and the next oldest removable one goes

#### Scenario: Person between Allow and the exchange

- **WHEN** the oldest unauthorized Claude client holds a code issued seconds ago and Claude registers into a full table
- **THEN** that client stays, the next oldest removable client goes, and the pending exchange succeeds

#### Scenario: Owner-created client

- **WHEN** the owner created a client in Settings and dynamic registrations fill the table
- **THEN** the owner's client is never removed and does not count toward the 200
