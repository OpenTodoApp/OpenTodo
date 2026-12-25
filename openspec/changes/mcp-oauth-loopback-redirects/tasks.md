## 1. Server

- [x] 1.1 `internal/mcpoauth/loopback.go`: RFC 8252 §7.3 validation (`http://127.0.0.1` / `http://[::1]`, any port, exact path and query, non-loopback `http` refused), port-agnostic matching, `LocalAppName`, `Client.Loopback()` and `Client.Public()`; `CreateClient` stores no secret for loopback clients; `Authenticate` accepts public clients by id; `AllowsRedirect` and `DisplayName` use the loopback rules; verify `go test ./internal/mcpoauth -run 'TestValidLoopbackRedirect|TestLoopbackRedirectPortAgnosticMatching|TestLoopbackClientIsPublic'`
- [x] 1.2 `internal/httpapi/mcp_oauth.go`: dynamic registration accepts all-loopback addresses as a public `read` client (`token_endpoint_auth_method: none`, no `client_secret` in the answer), refuses non-loopback `http` and mixes, advertises `none` in the metadata, and names the consent/connected apps/token as `Local app on this computer`; verify `go test ./internal/httpapi -run 'TestMCPOAuthLoopback|TestMCPOAuthDiscovery|TestMCPOAuthDynamicRegistrationPlatforms'`

## 2. Tests

- [x] 2.1 `internal/httpapi/mcp_oauth_loopback_test.go`: loopback registration and full flow without a secret including IPv4 and IPv6 on another port, PKCE and exact redirect binding, refresh rotation and revocation by client id, refusal of non-loopback `http`/look-alike/mixed addresses, and the local-app consent/connected-app/token name; verify `go test ./internal/httpapi -run TestMCPOAuthLoopback`

## 3. Docs

- [x] 3.1 `docs/mcp-oauth.md` (loopback row and "Connecting Codex"), `docs/api.md`, `docs/mcp.md`, `docs/security/threat-model.md`, `docs/architecture.md`, `docs/openapi.json` (regenerate with `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`); verify `make docs-check`
- [x] 3.2 Changelog fragment `changelog.d/Added/mcp-oauth-loopback-redirects.md`; verify `make repo-check`

## 4. Verification

- [x] 4.1 `npx @fission-ai/openspec@1.13.2 validate mcp-oauth-loopback-redirects --strict` and `gofmt -l` on changed Go files
- [ ] 4.2 Final verification: `make check` passes and the change is archived with its changelog fragment in the finishing pull request; not run or archived in this task
