## Why

The favourites are a synced preference, so the web and phone apps show the same pinned projects, labels, filters and notes. A client that talks only to the REST API, such as a desktop companion, cannot read them: `GET /api/v1/me` carries other preferences such a client needs (`time_format`, `day_parts`), but not this one, and the sync log or the full export is far more than a few ids. Asked for in #3886, from Buddy for OpenTodo.

## What Changes

- `GET /api/v1/me` carries `favourites`: the stored `kind:id` entries in order, an empty list when there are none.
- A token limited to chosen workspaces does not get the field.

Out of scope: a write route, since the preference is written through sync as before. No ROADMAP row: a small API addition.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `appearance-preferences`: a new requirement "API clients read the favourites".

## Impact

- `internal/httpapi/auth_handlers.go`: one field in the `/api/v1/me` answer, next to `time_format`.
- `internal/httpapi/testdata/v1_surface.json` and `docs/openapi.json`: the new response field (additive).
- `docs/api.md`: the field in the `/api/v1/me` row.
- No op, field or sync change; the preference is read, never written, here.
