## Why

The time format (`12h`, `24h` or `system`) is a synced preference, so the web and phone apps show times the way the user chose. A client that talks only to the REST API, such as a desktop companion or a script, cannot read it: `GET /api/v1/me` already carries the preferences such a client needs to behave like the app (`day_parts`, `energy_levels`, `time_sectors`, `keep_open_subtasks`), but not the time format, so those clients show 24-hour times to someone who chose a 12-hour clock.

## What Changes

- `GET /api/v1/me` carries `time_format`: `"12h"`, `"24h"`, or `"system"` when the account follows its language or has never chosen. An unknown stored value reads as `"system"`.

Out of scope: the date format and the first day of the week (the same reasoning applies; they can follow if clients need them), and any write route, since the preference is written through sync as before. No ROADMAP row: a small API addition.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `date-time-preferences`: a new requirement "API clients read the time format".

## Impact

- `internal/httpapi/auth_handlers.go`: one field in the `/api/v1/me` answer, next to `day_parts`.
- `internal/httpapi/testdata/v1_surface.json`: the new response field, recorded with `-update` (additive).
- `docs/api.md`: the field in the `/api/v1/me` row.
- No op, field or sync change; the preference is read, never written, here.
