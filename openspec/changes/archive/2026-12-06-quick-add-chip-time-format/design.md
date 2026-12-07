## Context

`parseAccount` reads `user_prefs` once per parse for the language, date order, day parts, energy and sectors. `dueText` writes the due chip from `mail.FormatDay` and the stored time.

## Decisions

### D1. The server's own clock text

The time is written by `templatelib.FormatTime` with `templatelib.Hour12`, which the server's other texts (routine emails, notes) already use: `h:MM AM/PM` on a 12-hour clock, `HH:MM` on a 24-hour one.

### D2. `system` follows the language

The server cannot read the client's locale, so `system` and an unset value take the clock of the account's language, as `templatelib.Hour12` does elsewhere: 12-hour for English, 24-hour otherwise.

## Data model

None.

## Interface budget

No screen changes; the chip's text changes only for 12-hour accounts.
