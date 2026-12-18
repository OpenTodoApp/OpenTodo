# Proposal

## Why

A token limited to chosen workspaces cannot start `ot mcp --decrypt`, `ot mcp`, `ot encryption status` or the CLI's write gate, because they all read `GET /api/v1/me` first and that route refuses such a token (issue #2831). A person with an end-to-end encrypted account who wants a local assistant on one workspace only has to give it a token over every workspace, the less safe choice.

## What Changes

- `GET /api/v1/me` accepts a token limited to chosen workspaces and answers it with only `user`, `auth`, `encryption`, `minClientVersion` and the person's own preferences (`time_format`, `day_parts`, `energy_levels`, `time_sectors`, `keep_open_subtasks`). Everything that may describe the rest of the account (kept-away projects, today's closed list, attachment usage, MFA, automations, maps, speech) is left out, and a field added to `/me` later stays out until it is listed.
- Docs: `docs/api.md` (token scopes) and `docs/mcp.md` (encrypted accounts on your computer).

Not **BREAKING**: no op, no column, no environment variable. Sessions and tokens over every workspace get the same answer as before.

## Out of scope

- Opening `GET /api/v1/encryption/keys` to limited tokens: the key is unlocked once with a full sign-in and stays in the key file.
- Per-workspace encryption keys.
- Any other account route (`/me/activity`, settings, sync, export), which keeps refusing limited tokens.

## Roadmap

No `ROADMAP.md` item; it fixes how two shipped features (`token-workspaces`, `mcp-projects` decryption) combine.

## Capabilities

### Modified Capabilities

- `account-access`: "Tokens limited to chosen workspaces" declares `GET /api/v1/me` workspace-aware with a reduced answer.

## Impact

`internal/httpapi/router.go` (the route's policy), `internal/httpapi/auth_handlers.go` (`handleMe`), tests in `internal/httpapi` and `internal/cli`, `docs/api.md`, `docs/mcp.md`.
