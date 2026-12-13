# Design

## Decisions

- **D1 — Device-local action list (1 to 3 buttons).** Stored in `Prefs.notificationActions` as a JSON array of action wire keys (`done`, `snooze_10m`, `snooze_30m`, `snooze_1h`, `snooze_3h`, `snooze_tomorrow`, `snooze_until`, `dismiss`), defaulting to `["done", "snooze_10m", "dismiss"]`. Android notification bars show at most 3 actions, so selection is capped at 3.
- **D2 — Web engine snooze target (`until`).** `shellUrlAction` parses optional `until=<unixMs>` on `action=snooze` and `applyReminderAction` passes it directly to `snoozeReminder(id, until, now)`, writing the exact same reminder op as in-app snooze. Older bundles offer the three default actions.
- **D3 — Per-device settings.** Each ordered slot is editable on its own. Choosing an action already in use swaps the two positions.
- **D4 — Picker.** A private activity opens directly from the notification. Confirm only a future instant on the same active firing. Cancellation leaves the notification intact. Use the phone's clock format and time zone. Leave the local schedule and op queue untouched until confirmation.
- **D5 — Compatibility.** No new permissions, dependencies or op fields. A queued absolute target survives delayed delivery.
- **D6 — Suggested times.** Use local calendar days. Show each instant once and reuse picker validation for suggestions and confirmation.
- **D7 — Native layout.** Use the same theme, sheet and header as notification settings. Keep the platform calendar and clock behind the two editable fields.
