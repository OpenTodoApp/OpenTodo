# Design: calendar colours

- **Storage.** `calsync_calendar_colors(connection_id, calendar_url, color)`, deleted with the connection. Server data like the connection itself, never an op, because the managed subscriptions it colours are server data too.
- **Cycle.** `shown.go` passes `ShownColor(chosen, provider, url)` to `EnsureManaged`: the choice, else the provider's, else `FallbackColor(url)`, an FNV hash of the URL over the palette without slate (the same hexes as `HUES`).
- **API.** `calendar_colors` on PATCH: each key one of the connection's calendars, each value `#rrggbb` or `""`; at most 200; 400 otherwise. The view lists the stored choices.
- **Interface.** In the Calendars dialog, the shown calendars become rows with their chip and a select; no new screen, no new shortcut.
