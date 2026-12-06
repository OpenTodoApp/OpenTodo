## Context

`parseAccount` reads `user_prefs` once per parse for the language, date order, day parts, energy and sectors. `dueText` writes the due chip from `mail.FormatDay` and the stored time.

## Decisions

### D1. The app's 12-hour text, with `AM`/`PM`

For `12h` the time is written `h:MM AM/PM`, as `formatTime` writes it in the web app. The app takes the day period from the locale and falls back to `AM`/`PM`; the server has no locale data, so it always uses the fallback.

### D2. `system` keeps the stored time

On `system` the app's `formatTime` returns the stored value, and the server does not know the client's language well enough to resolve a clock, so `system`, `24h`, an unset and an unknown value all keep `HH:MM`, as before. Only `12h` accounts see a change.

## Data model

None.

## Interface budget

No screen changes; the chip's text changes only for 12-hour accounts.
