# Proposal

## Why

The installed web app shows the number of today's open tasks on its icon (#725), with a per-device **Count** of Today, Earlier or Off (#1548). The App Store iPhone app is a WKWebView shell, and a web view has no Badging API, so its icon never shows a number, and Settings does not even offer the choice. Issue #2151 asks for the same badge in the iPhone app.

## What Changes

- **The web app publishes the badge to the iPhone app.** In the widgets' `publishWidget` payload it adds `badge: { counts }`: the count of each of the next 7 days, from the same function, the same tasks and the same per-device **Count** as the installed web app. Off and sign-out send no counts. Only a shell that lists the new capability `badge` gets the key; the Android app and older iPhone apps see no change.
- **The iPhone app sets its icon badge** from the stored publication: the count of the app's logical today (its day start included), on every publication (the visible app and the background refresh), when the app becomes active, and right after notifications are allowed. No counts clears it; a day without a count leaves it as it is. It lists `badge` in both runs.
- **No new permission prompt.** iOS shows a badge only once notifications are allowed, and the app already asks with `.badge` included, with the first reminder or the test notification, never at launch. The badge never asks by itself.
- **Settings → Notifications → App icon badge** shows in the iPhone app, with the same **Count**; its notice shows while the device's notifications are off.
- Shared bridge fixtures `widget-badge.json` and `widget-badge-off.json`, read by the iPhone app's tests.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-icon-badge`: the per-device switch also shows in the iPhone app; a new requirement for the badge in the iPhone app.

## Out of scope

- The Android app. Android has no counted icon badge for apps: launchers draw a dot, or a number, from the app's active notifications, so it is a launcher matter. The Android app does not list `badge` and ignores the key.
- A count carried by the scheduled reminder notifications (`UNNotificationContent.badge`), or by a push: the iPhone app has no push, and see design D4.
- Any server, sync or op change. The badge is display only.

## Roadmap

Not a `ROADMAP.md` row: a follow-up of `app-icon-badge` and `badge-overdue` for the iPhone app (#2151).

## Impact

`web/src/lib/appBadge.ts`, `shell.ts`, `shellPublish.ts`, `web/src/app/AppBadge.tsx`; `mobile/ios/OpenTodo/WidgetPublication.swift`, `Reminders.swift`, `Bridge.swift`, `BridgeHost.swift`, `AppDelegate.swift`, `AppModel.swift`; tests and fixtures; `docs/app-icon-badge.md`, `docs/ios-app.md`. No new dependency, string, environment variable or op field.
