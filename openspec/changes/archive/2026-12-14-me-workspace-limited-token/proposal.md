# Proposal

## Why

Workspace-limited API tokens (`--limit-to`) could not start CLI and MCP flows that inspect the credential or encryption state first (`ot mcp --decrypt`, `ot mcp`, `ot encryption status`, `ot auth set-token`) because `GET /api/v1/me` was not declared workspace-aware and refused every restricted token with 403 `token_restricted` (GitHub issue #2831). Returning the full `/api/v1/me` payload to a restricted token would expose account-wide metadata that can describe other workspaces (such as `agent_excluded_projects`, `closed_list`, `mfa`, `automations`, `attachments`, `maps`, `speech`, `time_format` and `config_warnings`).

## What Changes

- Declare `GET /api/v1/me` workspace-aware (`signedIn.Workspaces()`) so workspace-limited tokens are admitted.
- When the caller is a workspace-limited token, answer `GET /api/v1/me` with a reduced JSON object containing only `user` (`id` only), `auth` (the token's own scope and write-gate metadata) and `encryption` (`enabled` and `keyVersion`), omitting all account-wide fields.
- Describe the reduced shape in `docs/openapi.json` (and `internal/httpapi/openapi.json.gz`) as its own `anyOf` response variant alongside the full response so full-credential clients keep their required-field guarantees.
- Document the reduced response in `docs/api.md`.

Not **BREAKING**: no new environment variable, no op log change, no data model change, and full-credential callers of `GET /api/v1/me` keep the exact same response shape and required fields.

## Out of scope

- Exposing workspace-scoped subsets of account-wide `/api/v1/me` fields (such as filtering `agent_excluded_projects` or `closed_list` per workspace).
- Opening any other account-wide route (`/api/v1/sync`, export, import, settings, members, workspace management, tokens, backups) to workspace-limited tokens.

## Roadmap

No `ROADMAP.md` item covers this specifically; it completes the workspace-limited API token capability (`token-workspaces`, issue #2831).

## Capabilities

### Modified Capabilities

- `account-access`: name `GET /api/v1/me` and its reduced response under "Tokens limited to chosen workspaces", with a scenario.

## Impact

- `internal/httpapi/router.go`, `internal/httpapi/auth_handlers.go` (`handleMe`).
- `internal/httpapi/surface_test.go`, `internal/httpapi/openapi_schema_test.go`, `internal/httpapi/openapi_test.go`, `docs/openapi.json`, `internal/httpapi/openapi.json.gz`, `docs/api.md`.
- Tests: `TestWorkspaceReachRoutes`, `TestMeWithWorkspaceLimitedToken`, `TestMCPDecryptWithWorkspaceLimitedToken`, `TestOpenAPIDescription`.
