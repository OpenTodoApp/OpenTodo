# Spec Delta

## MODIFIED Requirements

### Requirement: Protected-resource metadata

The server SHALL serve `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-protected-resource/mcp` with `resource` naming `<origin>/mcp`, `authorization_servers` naming the origin, `scopes_supported` `["agent","read"]` and `bearer_methods_supported` `["header"]`. Both SHALL be anonymous and SHALL answer 404 while the owner's MCP setting is off.

#### Scenario: A client discovers the resource

- **WHEN** an anonymous client reads `/.well-known/oauth-protected-resource` on a server whose base URL is `https://tasks.example.com`
- **THEN** the response is 200 with `resource` = `https://tasks.example.com/mcp` and that same origin as the only authorization server

#### Scenario: Discovery while MCP is off

- **WHEN** the owner's MCP setting is off and a client reads either document
- **THEN** the response is 404

#### Scenario: Agent listed first

- **WHEN** a client reads either metadata document
- **THEN** `scopes_supported` is `["agent","read"]`, in that order

### Requirement: Authorization-server metadata

The server SHALL serve `GET /.well-known/oauth-authorization-server` with `issuer`, `authorization_endpoint`, `token_endpoint`, `registration_endpoint`, `revocation_endpoint`, `response_types_supported` containing `code`, `grant_types_supported` containing `authorization_code` and `refresh_token`, `code_challenge_methods_supported` `["S256"]`, `scopes_supported` `["agent","read"]` and `token_endpoint_auth_methods_supported` containing `client_secret_post`, `client_secret_basic` and `none`. It SHALL be anonymous and SHALL answer 404 while MCP is off.

#### Scenario: The metadata names the flow

- **WHEN** a client reads the authorization-server document
- **THEN** the authorize, token, registration and revocation endpoints are absolute addresses under the server's origin

#### Scenario: Public clients are advertised

- **WHEN** a client reads the authorization-server document on a server with MCP enabled
- **THEN** `token_endpoint_auth_methods_supported` contains `none` beside `client_secret_post` and `client_secret_basic`

### Requirement: Authorize validates and redirects

The authorize step and the consent calls SHALL validate the client, the registered `redirect_uri`, `response_type=code` and `code_challenge_method=S256`, answering 400 without a `Location` when the client or address is wrong. A registered address SHALL match only itself, except a known platform's prefix, which SHALL match that prefix followed by exactly one segment that is not empty, `.` or `..` and holds no `/`, `\`, `?`, `#`, `%`, white space or control character, and except a stored loopback redirect, which SHALL match the same `127.0.0.1` or `[::1]` host literal, path and query on any port and nothing else. The code's scope follows "Granted scope".

#### Scenario: An agent client stays writable

- **WHEN** an `agent` client authorizes with `scope=agent` because that is the first scope the metadata lists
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

## ADDED Requirements

### Requirement: Granted scope

A code SHALL carry the narrower of the scope the request asks for and the client's own: a request without `scope` gets the client's scope; a request naming `agent` gets `agent` only from an `agent` client and `read` otherwise; a request naming only `read` gets `read`. A request naming no scope this server knows SHALL be refused with `invalid_scope`. The consent screen SHALL show the scope the code would carry. Grants made before this rule keep their stored scope.

#### Scenario: A read request to an agent client

- **WHEN** an `agent` client authorizes with `scope=read`
- **THEN** the consent screen shows `read`, the code carries `read`, and the token response reports `read`

#### Scenario: An agent request to a read client

- **WHEN** a `read` client authorizes with `scope=agent`
- **THEN** the code carries `read`

#### Scenario: No scope asked

- **WHEN** an `agent` client authorizes without a `scope` parameter
- **THEN** the code carries `agent`

#### Scenario: Unknown scope

- **WHEN** a client authorizes with `scope=admin`
- **THEN** the answer is the registered redirect with `error=invalid_scope` and no code
