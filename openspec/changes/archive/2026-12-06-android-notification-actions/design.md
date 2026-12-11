# Design

## Decisions

- **D1 — Device-local action list (1 to 3 buttons).** Stored in `Prefs.notificationActions` as a JSON array of action wire keys (`done`, `snooze_10m`, `snooze_30m`, `snooze_1h`, `snooze_3h`, `snooze_tomorrow`, `dismiss`), defaulting to `["done", "snooze_10m", "dismiss"]`. Android notification bars show at most 3 actions, so selection is capped at 3.
- **D2 — Web engine snooze target (`until`).** `shellUrlAction` parses optional `until=<unixMs>` on `action=snooze` and `applyReminderAction` passes it directly to `snoozeReminder(id, until, now)`, writing the exact same reminder op as in-app snooze. On older servers that ignore `until`, `NotificationActionReceiver` also re-arms the local alarm at `until` so the chosen snooze time is always honored on the device.
- **D3 — Native Kit sheet from Settings → Notifications.** `NotificationActionsActivity` renders with `ProvideKit` + `Sheet` and is opened from an in-app **Settings → Notifications** card injected via `Bridge`.
- **D4 — Data model & size.** No server, op-log, or third-party dependency change; no new Android permission.
