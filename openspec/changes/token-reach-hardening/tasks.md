## 1. Key record

- [ ] 1.1 `auth.TokenInfo.OAuth`: the token lookup joins `mcp_oauth_grant` on `token_id` (live grants only); add an index on `mcp_oauth_grant(token_id)` if none exists (additive migration step); verified by `go test ./internal/auth -run TestTokenInfoOAuth` (personal token false, OAuth token true, refreshed token true, revoked grant's token refused)
- [ ] 1.2 `routePolicy.Personal()` and `GET /api/v1/encryption/keys` behind it; the policy table test lists the route; verified by `go test ./internal/httpapi -run 'TestEncryptionKeysCredentials|TestRoutePolicyTable'` (session, `full`, `agent`, `admin`, `app` → 200; `read`, OAuth `read` and OAuth `agent` → 403 `insufficient_scope`; anonymous → 401)
- [ ] 1.3 `ot encryption unlock` maps the 403 to the message of design D2; verified by `go test ./internal/cli -run TestUnlockReadToken` and `TestUnlockWithEnvToken` (the key is stored for the profile and the bridge starts with the profile's `read` token)
- [ ] 1.4 The Obsidian plugin and the web app read the record with a session, `full` or `app` credential; verified by `npm test` in web/ and the Obsidian tests (`vitest run --config vitest.config.mjs` in obsidian/)

## 2. Keep away from AI assistants on REST

- [ ] 2.1 `withTokenReach` puts the kept-away projects on the context for `read` and `agent` tokens (`opsync.WithHidden`), using the resolver of `internal/agenttools/exclusions.go`; verified by `go test ./internal/sync -run TestHiddenProjects`
- [ ] 2.2 Lists, counts, searches and activity leave hidden projects out; by-id reads and task sub-routes (comments, attachments, attachment content, time entries, occurrences, history, activity) answer 404 `not_found`; verified by `go test ./internal/httpapi -run TestKeptAwayRESTReads` (each route of design D3 with `read`, `agent`, OAuth `agent` and `full` tokens, and a sub-project inheriting the switch)
- [ ] 2.3 `GET /api/v1/export` refuses a `read` or `agent` token with 403 `insufficient_scope` while a visible project is kept away; verified by `go test ./internal/httpapi -run TestExportKeptAway`
- [ ] 2.4 `GET /api/v1/sync/events` carries no project content for these tokens (or leaves hidden projects out); verified by `go test ./internal/httpapi -run TestEventsKeptAway`
- [ ] 2.5 `go test ./...`

## 3. OAuth scope

- [ ] 3.1 `grantedScope` grants the narrower scope (design D4) and both metadata documents list `["agent","read"]`; verified by `go test ./internal/httpapi -run 'TestGrantedScope|TestOAuthMetadata|TestOAuthConsentScope'`
- [ ] 3.2 Connect a real Gemini, ChatGPT and Claude connector to a test server with an `agent` client and a `read` client and record the scope each asks for and gets; observable in `GET /api/v1/me/oauth-grants`; noted in the pull request

## 4. Docs and changelog

- [ ] 4.1 `docs/e2ee.md`, `docs/mcp.md` ("Encrypted accounts on your computer": which token unlocks, the `OPENTODO_TOKEN` way for a `read` profile; "Keep away from AI assistants" now covers `read` and `agent` tokens on REST; scopes), `docs/api.md` (token scopes table, the export refusal); verified by `make docs && make docs-check`
- [ ] 4.2 Changelog fragment `changelog.d/Security/token-reach-hardening.md`; verified by `make repo-check`
- [ ] 4.3 `openspec validate token-reach-hardening --strict` and `make check`
