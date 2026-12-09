## Why

The due chip that `POST /api/v1/quick-add/parse` returns joins the date with the stored `HH:MM`, so an account that chose the 12-hour time format sees `Sat 5 Dec 21:00` in every client that shows the server's chips, such as desktop companions, while the app itself writes `9:00 PM`. The parse already reads the user's preferences for its language and date order; it ignores the time format.

## What Changes

- The due chip of `POST /api/v1/quick-add/parse` writes its time on the account's clock: `9:00 PM` when the time format is `12h`, `HH:MM` when it is `24h`, and on `system` or never set the clock of the account's language (12-hour for English). The parsed `fields.due.time` stays `HH:MM`.

Out of scope: the chip's date order and the deadline chip's text, which do not carry a time. No ROADMAP row: a small API fix.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `date-time-preferences`: a new requirement "Quick-add preview chips follow the time format".

## Impact

- `internal/httpapi/quickadd.go`: the due chip's time text, from the preference already read for the parse.
- `docs/api.md`: the quick-add `chips` line.
- No new field, op or sync change; the response shape is unchanged.
