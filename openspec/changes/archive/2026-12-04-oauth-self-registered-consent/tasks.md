# Tasks

## 1. Server

- [x] 1.1 `Client.DisplayName()` and `Client.ClaimedName()` in `internal/mcpoauth/platforms.go`; verified by `go test ./internal/mcpoauth -run TestClientDisplayName`
- [x] 1.2 The consent info, Connected apps and access token names use the display name, the consent info carries `claimedName`; verified by `go test ./internal/httpapi -run 'TestMCPOAuthSelfRegisteredNameIsNotTheIdentity|TestMCPOAuth|TestConnectedApps'`

## 2. Web

- [x] 2.1 The consent screen quotes the claimed name in its secondary line only; verified by `npx vitest run src/app/oauthConsent.test.tsx` and `npx tsc --noEmit -p web`
- [x] 2.2 The new string in every shipped catalog; verified by `node scripts/i18n-check.mjs`

## 3. Docs

- [x] 3.1 `docs/mcp-oauth.md` explains the name shown for a client that registered itself; verified by `make docs-check`
- [x] 3.2 Changelog fragment in `changelog.d/Security/`
