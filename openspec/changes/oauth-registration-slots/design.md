# Design

## Context

`handleOAuthRegister` (`internal/httpapi/mcp_oauth.go`) checks the redirect addresses against the known platforms (`internal/mcpoauth/platforms.go`: `google` "Gemini", `openai` "ChatGPT", `anthropic` "Claude"), calls `PruneDynamicClients` (removes dynamic clients older than 24 hours with no row in `mcp_oauth_grant`, returns the count left) and refuses with 503 when 200 remain (`MaxDynamicClients`). Registration is limited to 5 a minute per client address. A dynamic client's platform is not stored but follows from its redirect addresses (`platformHolding`).

## Decisions

### D1. Evict the oldest unauthorized client

After pruning, when the count is at the cap, `Store.MakeRoom(ctx, platform)` deletes one client in a transaction and the registration proceeds. A candidate is a dynamic client that:

- has no row in `mcp_oauth_grant` (never authorized, revoked grants included: a client someone once authorized stays until the owner deletes it);
- has no unexpired row in `mcp_oauth_code` (nobody is between Allow and the token exchange, at most 60 seconds);
- belongs to the registering platform, or to a platform that holds more dynamic clients than its share (D2).

The oldest candidate by `created_at` goes. With no candidate, registration answers 503 `temporarily_unavailable` as today (the table is full of authorized clients, which only the owner can clear).

An evicted client that comes back to authorize gets the usual 400 for an unknown client; the platforms register again when that happens.

Rejected:

- **Refuse and shorten the 24-hour prune.** Any interval can be refilled faster than it expires.
- **Evict the newest.** A flood would then only churn its own entries, but a real client registered during the flood would be the newest and go first.
- **Random eviction.** Harder to test and reason about, with no gain over oldest-first plus shares.

### D2. A reserved share per platform

`share = MaxDynamicClients / len(Platforms)` (integer division: 66 with three platforms; the 2 left over are unreserved). A registration may evict a client of its own platform, or of another platform only while that platform holds more than its share. So whatever one platform's registrations do, every other platform keeps at least its share of the clients it already has, and a fresh registration of an under-share platform always finds room in the unreserved slots or above another platform's share. Counting per platform reads the redirect addresses of at most 200 rows, done in Go inside the transaction.

Residual: registrations of one platform can still push out that same platform's unauthorized clients. The per-address rate limit bounds how fast one source can do it, and the pending-code exemption protects a person who has already pressed Allow.

### D3. Audit

Each eviction records `mcp_oauth.client_deleted` with the client id, `reason: evicted` and the platform, without an actor. No log line per eviction (a flood would flood the log); the audit log is retained and bounded as usual.

## Data model impact

None: no column, no table, no op. Clients are server state.

## Size impact

None: no dependency. Container image and runtime memory unchanged.

## Interface budget

No screen changes.
