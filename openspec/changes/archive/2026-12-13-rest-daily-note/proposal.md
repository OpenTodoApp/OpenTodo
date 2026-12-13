## Why

A REST client (a desktop companion, #2703) lists and edits notes, daily notes included, but cannot create the note of a day that has none: a daily note's id is derived from the user and the day, and `POST /api/v1/notes` cannot set it. A note made there would not be that day's note, so the client has to send the user to the web app.

## What Changes

- `PUT /api/v1/daily-notes/{day}` answers the token's user's daily note of `day` (`YYYY-MM-DD`): 200 with it when it exists, 200 when it was in the Trash and came back, 201 when it was created with the same id, title, template text, labels and project as the apps and the routine step write. Same shape and `body_version` as `GET /api/v1/notes/{id}`.
- The route is idempotent and writes through the op log like every REST write.
- The template filling of the routine step moves to one shared function (`rules.DailyDraft`) so the step and the route write the same note.

Out of scope: a CLI or MCP command for it, a route for a range of days, a daily note on an encrypted account through REST (refused 409 `encryption_enabled`, as other plaintext writes are).

Roadmap: none; a small addition to the REST API of `daily-notes`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `daily-notes`: a REST route that opens or creates the note of a day.

## Impact

- Server: `internal/httpapi/notes.go` (the route), `internal/rules/notes.go` (the shared draft). No new op field, no migration, no new environment variable.
- Docs: `docs/api.md`, `docs/openapi.json`.
