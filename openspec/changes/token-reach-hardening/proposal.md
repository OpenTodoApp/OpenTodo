# Proposal

## Why

Three places let a token reach further than the person who issued it meant:

1. **The encryption key record.** `GET /api/v1/encryption/keys` answers any signed-in credential, including a `read` token and the access token of an AI app connected through OAuth. The record is wrapped, but whoever holds it can test passphrases offline at their own pace. Only the person's own devices and their own `ot` need it. This closes the gap where a credential meant for reading tasks could carry away the account's wrapped key.
2. **"Keep away from AI assistants".** The switch hides a project from the MCP tools, the in-app assistant and the agent routes, but a `read` or `agent` token can still read the same project over the ordinary REST routes (`GET /api/v1/tasks`, `/api/v1/{collection}/{id}`, attachments and their content). Those tokens are what people give assistants and scripts acting for one, so the switch should hold for them too.
3. **OAuth scope.** An AI app whose client allows `agent` gets `agent` even when its authorization request asks only for `read`. A request should get what it asked for, never more than the client allows.

## What Changes

- **Key record for personal credentials only.** `GET /api/v1/encryption/keys` answers a session and the person's own `full`, `admin`, `agent` and `app` tokens. A `read` token and every access token issued through an MCP OAuth grant (whatever its scope) get 403 `insufficient_scope`. `ot encryption unlock` with a `read` profile exits with that error and says which token to use; the docs show how to unlock once with another token.
- **The switch covers `read` and `agent` tokens on REST.** Lists, counts and searches leave out kept-away projects and everything in them; reading one of their entities by id, including attachment content, answers 404 `not_found` as for a deleted or foreign item. The export refuses such a token with 403 `insufficient_scope` while the account can see a kept-away project. Sessions and `full`, `admin` and `app` tokens are unaffected, as are sync, CalDAV, calendar feeds, webhooks, public links and the digest.
- **OAuth grants what was asked.** The authorize step grants the narrower of the requested scope and the client's own; an empty request gets the client's own. The metadata lists `agent` before `read`, so a platform that asks for the first listed scope (Gemini) still gets an `agent` client's full scope.
- Docs: `docs/e2ee.md` and `docs/mcp.md` (which token unlocks; the bridge with a `read` token), `docs/api.md` (token scopes table, the export), the "Keep away from AI assistants" section of the AI docs.

Not **BREAKING** for the op log or configuration. It narrows what `read` and `agent` tokens see; an integration that relied on reading kept-away projects with such a token needs a `full` token.

## Out of scope

- Turning the switch into a general per-token project filter (token workspaces already do that).
- Hiding kept-away projects from sessions, `full` tokens, sync or the export made with a session or a `full` token.
- Changing how the key record is wrapped or the key-derivation bounds.
- The OAuth consent screen's wording beyond showing the granted scope it already shows.

## Roadmap

No `ROADMAP.md` item covers it. It is hardening from an internal review of the server, in the area of the threat model of `external-security-review` (1.0 "Trust", attackers "`read`/`agent` token holder" and "a compromised AI provider").

## Capabilities

### Modified Capabilities

- `end-to-end-encryption`: a new requirement says which credentials read the key record.
- `local-mcp-decryption`: "Unlocking the account key on the user's machine" names the token it needs; the rest of that requirement moves to its own requirement.
- `agent-project-exclusion`: "What the switch hides" counts REST reads with `read` and `agent` tokens as assistant surfaces; the list of what is hidden and the REST behaviour get their own requirements.
- `mcp-server`: "Authorize validates and redirects" grants the narrower scope; the two metadata documents list `agent` first.

## Impact

- `internal/auth` (token lookup tells an OAuth-issued token apart), `internal/httpapi/policy.go` (a policy for personal credentials), `internal/httpapi/encryption.go`, `internal/httpapi/mcp_oauth.go` (`grantedScope`, metadata), the REST read paths (`router.go` collections, attachments, comments, activity, history, time entries, occurrences, export), `internal/agenttools/exclusions.go` (shared resolver), `internal/cli/cmd_encryption.go` (error message).
- No new environment variable, no dependency, no op, no column.
