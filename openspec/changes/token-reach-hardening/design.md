# Design

## Context

- Route policies (`internal/httpapi/policy.go`) decide by session or token scope: `signedIn` admits every scope, `FullTokens()` admits `full`, `admin` and `app`, `TokensAdmin` admits `admin` only. `GET /api/v1/encryption/keys` is `signedIn`.
- An MCP OAuth access token is an ordinary row in `api_tokens` with scope `read` or `agent` and an expiry; its grant in `mcp_oauth_grant` points to it through `token_id` (swapped on every refresh, cleared on revocation). App sign-in tokens (`app`) live in `app_sign_in_grant` and are the person's own device.
- "Keep away from AI assistants" is enforced in `internal/agenttools` (the tool registry, resources, prompts, the in-app assistant) and on the agent REST routes. The generic REST routes already narrow a token limited to workspaces through `opsync.WithReach` (`token-workspaces`).
- `grantedScope` (`mcp_oauth.go`) returns the client's scope whenever the client is `agent`, because Gemini asks for the first scope the metadata lists, which is `read`.

## Decisions

### D1. Telling an OAuth-issued token apart

The token lookup (`Service.UserByTokenInfo`, the query that already joins the scope side tables) adds `LEFT JOIN mcp_oauth_grant g ON g.token_id = t.id AND g.revoked_at = 0` and sets `TokenInfo.OAuth = g.id IS NOT NULL`. A refreshed grant points to its new token before the token is handed out, and a revoked grant's token is deleted, so the join is exact without a new column.

Rejected:

- **A marker table `api_token_oauth` written at mint time.** Also exact, but a second record of a fact the grant table already holds, and one more table to clean on revocation.
- **"Has an expiry".** Other tokens may get expiries later; it would silently widen the rule.
- **Scope alone.** OAuth clients get `agent` too, and a personal `agent` token is the documented token for `ot mcp --decrypt`.

### D2. A policy for personal credentials

`routePolicy.Personal()` admits a session and a token whose scope is `full`, `admin`, `agent` or `app` and whose `OAuth` is false; anything else gets 403 `insufficient_scope` with "the encryption key record needs a signed-in session or your own full, agent or admin token". `GET /api/v1/encryption/keys` uses it; `PUT` and `DELETE` keep their stricter policies. The policy table test lists the route. `app` stays admitted: it is the person's own app, which needs the record to unlock on the device.

`ot encryption unlock` maps the 403 to: "Unlocking needs a full, agent or admin token. Run it once with OPENTODO_TOKEN set to such a token; the key is stored for this profile and a read-only bridge keeps working with its read token." The key file is per profile, so the read-only bridge keeps its `read` token for everything else. `docs/mcp.md` step 2 says so.

### D3. The switch on REST reads

`withTokenReach` gains a second narrowing: for a token whose scope is `read` or `agent` (personal or OAuth), it resolves the kept-away projects the person can see (`agenttools.Exclusions`, the same resolver the tools use, one query on `project_agent_exclusions` plus the project parents already loaded for reach) and puts them on the context (`opsync.WithHidden`). The places that honour reach honour it too:

| Route family | Behaviour for a `read`/`agent` token |
| --- | --- |
| `GET /api/v1/{collection}`, search and view filters, counts | rows of hidden projects left out |
| `GET /api/v1/{collection}/{id}`, task sub-routes (comments, attachments, attachment content, time entries, occurrences, history, activity, task page status) | 404 `not_found` |
| `GET /api/v1/activity`, `/me/activity`, workspace and project activity | entries of hidden projects left out |
| `GET /api/v1/export` | 403 `insufficient_scope` while any visible project is kept away |
| `POST /api/v1/sync`, `sync/events` | unchanged: `read` and `agent` are already refused on sync; the event stream carries no content (verified in task 2.4) |

The export refuses rather than filters: a partial export that looks complete is worse than a clear refusal, and a `full` token or a session exports everything.

Rejected: **refusing every undeclared route as `token-workspaces` does.** That would close `/api/v1/me`, settings reads and other routes that carry no project content, for every `read` token, which existing read-only integrations use.

### D4. Scope: what was asked, never more than allowed

```
grantedScope(client, requested):
  empty request                     → client
  request names agent and client=agent → agent
  request names read or agent       → read
  otherwise                          → refused (invalid_scope)
```

Both metadata documents list `scopes_supported` as `["agent", "read"]`, so a platform that asks for the first listed scope asks for `agent`; a `read` client narrows it to `read`. Existing grants keep their stored scope; the rule applies to new authorizations.

Rejected: **keep granting the client's scope** (today): a request that asked for read-only access gets write access the person may not expect from the platform's own screen.

## Data model impact

None: no column, no table, no op. `TokenInfo` gains an in-memory field.

## Size impact

None: no dependency. One extra indexed join on token lookup (`mcp_oauth_grant.token_id`; task 1.1 adds the index if it is missing). Container image and runtime memory unchanged.

## Interface budget

No screen changes. The CLI message and docs change.

## Open questions

- Gemini with `["agent","read"]`: confirm on a real Gemini connector that it asks for `agent` (task 3.2). If it asks for every listed scope, D4 still grants `agent` to an `agent` client.
- The export refusal for `read` tokens could surprise a backup script that uses a `read` token on an account with a kept-away project. The error names the switch; the docs say to use a `full` token for backups.
