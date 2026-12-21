# Proposal

## Why

AI connector platforms (Gemini, ChatGPT, Claude) register themselves anonymously at `POST /oauth/register` before a person connects them. The server keeps at most 200 dynamically registered clients and removes the ones nobody authorized after a day; while 200 remain, registration answers 503 `temporarily_unavailable`. Anyone who can reach the server can therefore keep the table full of clients that never complete an authorization, and a person trying to connect a real assistant is turned away for up to a day. This change closes that gap: a full table makes room instead of refusing, and no platform's registrations can push out another platform's.

## What Changes

- **A full table evicts instead of refusing.** When 200 dynamic clients exist, a registration removes the oldest dynamic client that never completed an authorization and has no pending authorization code, and then registers. Registration answers 503 only when no client can be removed.
- **Each platform keeps a reserved share** of the 200 slots: 66 each for Gemini, ChatGPT and Claude (the floor of 200 divided by the number of platforms). A registration may remove a client of its own platform, or of a platform holding more than its share, never one of a platform at or under its share.
- **Authorized clients are never evicted**, nor clients created by the owner in Settings (they are not dynamic). The removal of a stale client after a day stays as it is.
- Each eviction is recorded as `mcp_oauth.client_deleted` with reason `evicted` (no account, as for the anonymous registration).
- Docs: `docs/mcp.md` (dynamic registration limits).

Not **BREAKING**: no new environment variable, no op change, no data model change.

## Out of scope

- Raising the 200 cap or making it configurable.
- Registration for platforms other than the three known ones (still refused).
- The per-address rate limit of registration (5 a minute), whose address comes from `client-ip-trust`.
- Owner-created clients and their management.

## Roadmap

No `ROADMAP.md` item covers it. It is hardening from an internal review of the server, in the area of the threat model of `external-security-review` (1.0 "Trust", attacker "anonymous internet").

## Capabilities

### Modified Capabilities

- `mcp-server`: "Dynamic registration only for known connector platforms" keeps what is registered and how; the limits move to a new requirement that evicts with a reserved share per platform.

## Impact

- `internal/mcpoauth/mcpoauth.go` (`PruneDynamicClients`, a new `MakeRoom`), `internal/mcpoauth/platforms.go` (the share), `internal/httpapi/mcp_oauth.go` (`handleOAuthRegister`), `internal/audit` (the reason attribute).
- No dependency, no column, no op.
