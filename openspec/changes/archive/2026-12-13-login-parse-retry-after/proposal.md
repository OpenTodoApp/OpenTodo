## Why

A client that hits the failed sign-in limit or the quick-add parse limit gets 429 `rate_limited` with no `Retry-After`, while the account lock, calendar feeds, routine runs and the assistant send one. A client then has to guess how long to wait (#1438, first question of the client guide).

## What Changes

- A refused sign-in (the per-address failed-password window) and a refused quick-add parse (60 a minute per account) answer 429 `rate_limited` with `Retry-After`: the whole seconds until the window ends, at least 1.
- The API reference says so, and the client guide drops the open question.

Out of scope: the other limits that still answer 429 without `Retry-After` (registration, invitations, password reset and others); a later change can give them the same header.

Roadmap: none; a small addition to the HTTP API.

## Capabilities

### New Capabilities

### Modified Capabilities
- `http-api`: `Retry-After` on the sign-in and quick-add parse limits.

## Impact

- Server: `internal/httpapi/ratelimit.go` (`refuseLimited`), `auth_handlers.go`, `quickadd.go`. No op, no migration, no new environment variable.
- Docs: `docs/api.md`, `docs/build-a-client.md`.
