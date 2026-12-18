# Design

## Decisions

### D1. Reduced `/api/v1/me` payload for workspace-limited tokens
`GET /api/v1/me` is registered with `signedIn.Workspaces()`. In `handleMe`, when `sessionFrom(r.Context()) == nil && tokenFrom(r.Context()).Workspaces != nil`, the handler returns early with:

```json
{
  "user": { "id": "<user-id>" },
  "auth": { ... },
  "encryption": { "enabled": true, "keyVersion": 1 }
}
```

- **Alternative rejected:** returning the full `/api/v1/me` response and filtering individual fields (`agent_excluded_projects`, `closed_list`, etc.). Every new account-wide field added to `handleMe` later would risk leaking information across workspaces by default. An explicit allow-list of `user.id`, `auth` and `encryption` fails closed.
- **Alternative rejected:** introducing a separate `/api/v1/me/token` endpoint. Existing CLI flows (`ot mcp --decrypt`, `ot encryption status`, `ot auth set-token`) and external clients already bootstrap from `GET /api/v1/me`.

### D2. OpenAPI response variant
Because `handleMe` now has two distinct `writeJSON` response shapes, merging them into one flat schema would drop `mfa`, `minClientVersion` and `user.{createdAt,email,name,role}` from `required` for every caller. Instead, `routeAnswers["GET /api/v1/me"]` emits an `anyOf` with both statically analysed shapes (full response first, reduced workspace-limited response second), preserving all required-field guarantees on the full variant while accurately documenting the reduced variant.

## Data model, sync and size impact

- **Data model / op log:** none. `GET /api/v1/me` is a read-only server-state endpoint; offline behaviour and sync convergence are unaffected.
- **Dependencies / container size / memory:** none.
