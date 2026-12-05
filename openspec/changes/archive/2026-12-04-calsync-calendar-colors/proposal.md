# Choose the colour of synced calendars

## Why

Calendars of a calendar sync connection were drawn in whatever colour the provider sent, rewritten on every cycle, and Google over CalDAV sends none, so all its calendars were the same grey (GitHub issue #2180).

## What Changes

- The connection's Calendars dialog offers a **Colour** beside each calendar shown in Day and Week: a palette hue, or **From the calendar**. The choice is stored with the connection (a server table, not an op), shown in the connection's view as `calendar_colors`, set through `PATCH /api/v1/calendar-sync/connections/{id}` with `calendar_colors: {url: "#rrggbb" | ""}`, and wins over the provider's colour on every cycle.
- A calendar the provider gives no colour gets a palette colour picked from its address, so calendars are told apart.
- Names keep following the provider (the issue's open question): only the colour becomes the person's.

Not **BREAKING**: one additive table, an optional request field and an additive response field.

Out of scope: renaming synced calendars, and colours from the calendar header's menu.

ROADMAP: not on the roadmap; GitHub issue #2180.

## Capabilities

### Modified Capabilities

- `calendar-sync`: ADDED "Calendar colours".
