## Why

After a server moves to a new domain and `OPENTODO_BASE_URL` names it, apps still open at the old address (the Android app, the browser extension's sidebar, a browser tab) could not sign out: the server refused the sign-out as cross-site, so the only way out was reinstalling (#3924).

## What Changes

- `POST /api/v1/auth/logout` is accepted when its `Origin` names the very host the request was sent to, even when that host is no longer the base URL's. Every other cookie write keeps the DNS-rebinding check.
- A page under a rebound name only carries that name's cookies, so the most such a sign-out can end is a session made at that name.

## Capabilities

### Modified Capabilities

- `account-access`: a new requirement, "Signing out at an old address".

## Impact

`internal/httpapi/auth_handlers.go` (`handleLogout`), `internal/httpapi/middleware.go` (`originIsRequestHost`), a test in `client_identity_test.go`. Sensitive: the security review is in the pull request.
