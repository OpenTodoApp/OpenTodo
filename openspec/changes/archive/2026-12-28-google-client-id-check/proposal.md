## Why

GitHub issue #3795: Connect Google opened Google's own page "The OAuth client was not found, Error 401: invalid_client". Google shows that page for a client ID it never issued (a mistyped or quoted value, the secret pasted as the ID, a project ID) and never returns to OpenTodo, so the panel could not say what to fix.

## What Changes

- Saving a Google client ID that does not have Google's shape is refused with `google_client_id_invalid`.
- Connect Google with such an ID (from the environment, or saved before this change) is refused before Google opens, with the same code, and the panel links to "Google refused the client".
- The guide names Google's message.

## Capabilities

### Modified Capabilities

- `calendar-sync`: Connecting Google checks the client ID's shape.

## Impact

`internal/calsync/google.go`, `internal/httpapi/calsync.go`, `internal/httpapi/calsync_handlers.go`, `web/src/app/CalendarSyncPanel.tsx`, `web/src/lib/i18n/errors.ts`, `docs/calendar-sync.md`. No new route, op field or setting.
