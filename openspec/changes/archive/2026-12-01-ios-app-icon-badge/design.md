# Design

## D1. The count rides on the widgets' publication

The iPhone app already receives the widgets' data on every local change, sync, lock and sign-out, debounced, from the visible app and from the background refresh (`publishToday` in `web/src/lib/shellPublish.ts`). The badge is one more key of that payload, not a new bridge method:

```json
"badge": { "counts": { "2026-12-01": 3, "2026-12-02": 4, "…": 0 } }
```

- **The same count as the installed web app.** `shellBadge` calls `badgeCounts`, the function behind the web app's badge and its service worker row, over the same tasks (the current workspace's visible open tasks, kept subtasks left out: `deriveSets(...).here`), the same `me` and the per-device **Count** read from the same `opentodo.appBadge` value. The visible app and the hidden background run share the web view's storage, so both read the person's choice.
- **Seven days, as the service worker's row.** The shell can pick the right number when the day turns before the web app runs again.
- **Off and sign-out: no counts**, which the shell reads as "clear". `forgetShellData` sends it with the empty widget, and so does Change server in the app.
- **Locked: as the widget.** The widgets' publication keeps its counts while an encrypted account is locked and drops titles and rows. The badge is a count only, so it is published the same way.
- **Only to a shell that lists `badge`.** The iPhone app lists it in the visible app and in the background run. The Android app does not, so its payloads and the existing fixtures are unchanged.
- **Compatibility.** An older web app sends no `badge`, and the shell leaves the badge alone. An older iPhone app does not list `badge`, so the web app neither sends the key nor shows the setting. The shell reads the key leniently: a `badge` it cannot read is dropped without costing the publication.

Rejected: a separate `setBadge` bridge method. It would need its own debounce, lock and sign-out handling, all of which the publication already has.

## D2. When the iPhone app sets it

`WidgetPublication.Publication.badgeCount(now:calendar:)` is pure: no badge → nil (leave it); no counts → 0 (clear); otherwise the count of the app's logical today (`logicalToday`, the day start included), nil when the publication has none for that day. `Reminders.showBadge` applies it with `UNUserNotificationCenter.setBadgeCount` (iOS 16), from:

- every publication (`BridgeHost.bridgedPublishWidget`), in the visible app and in the background refresh, so changes synced while the app is in the background update it whenever iOS runs the refresh;
- the app becoming active, for a turned day and for notifications allowed in iOS Settings meanwhile;
- right after the app was allowed to notify (the first reminder's question, the test notification).

The model lives in `WidgetPublication.swift`, which the widget extension also compiles, so it holds no side effect; the call is in the app target.

## D3. Permission: no new prompt

On iOS 16 and later `setBadgeCount` needs the notification authorization with `.badge`. The app's only requests already include `.alert, .sound, .badge` and come at the existing moments: the first reminder handed over by the visible app, and **Send a test notification** in Settings ("iOS asks to allow notifications when your first reminder is there, never at launch", shell-reminders-on D2). The badge never asks on its own, at launch or anywhere else: someone who has no reminders allows notifications with the test notification. Before that, iOS refuses `setBadgeCount` and the error is ignored; once allowed, D2 sets it at once.

Settings shows the App icon badge card in the iPhone app (`has('badge')`). Its notice, "On iPhone and iPad the badge appears only once notifications are allowed", shows while the device's notifications switch is off (turned off by the person or after a refusal); the web view cannot read the iOS authorization directly.

Rejected: asking when the person chooses Today or Earlier. Today is the default, so most people never choose, and it would add a second way to be asked for the same permission.

## D4. Closed app

iOS gives the app no push and runs its background refresh about hourly when it decides to. Between runs the badge keeps its number; when the day turns, the next run, or opening the app, picks the new day's count from the stored seven days. Setting `UNNotificationContent.badge` on each scheduled reminder was considered and left out: reminders and the widgets' data are two hand-overs with no order between them, so a notification could carry a count one change old, and the background refresh already covers the case.

## D5. Android

The Android shell shows no badge and does not get one here. Android has no API for a counted app icon badge: launchers show a dot, or on some a number, for the app's active notifications, which the Android app's reminder notifications already produce. The `badge` key is not sent to it (it does not list the capability) and its parser ignores unknown keys anyway.

## Interface budget

The App icon badge card already exists; it now also shows in the iPhone app. No list chrome, task property, sidebar destination, scroll region or shortcut changes, and no new string.

## Data model

None. A per-device localStorage value and a key of the shell publication; no op, no sync, no server field. Container image and runtime memory unchanged.
