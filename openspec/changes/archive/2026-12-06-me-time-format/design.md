## Context

`GET /api/v1/me` (the same answer as `/api/v1/auth/status` for a signed-in caller) reads the account's `user_prefs` row and adds the preferences a REST client needs to act like the app. The time format is stored as `user_prefs.time_format`, one of `system`, `12h`, `24h` (`web/src/lib/userPrefs.ts`).

## Decisions

### D1. The stored choice, not a resolved clock

The field carries the choice, not whether to show a 12-hour clock: `system` means "follow the language", and only the client knows the language it shows. A client resolves `system` the way the web app does (`resolveDateTime` in `web/src/lib/dates.ts`): from the locale's hour cycle.

### D2. Always present

The field is `"system"` when the row is missing or the value unknown, so a client never needs a second default. Older servers lack the field; a client treats that as `"system"` too.

## Data model

None: the preference already exists and syncs as before. No dependency, no size change.

## Interface budget

No screen changes.
