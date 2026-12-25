# Proposal

## Why

A user survey (December 2026) asked for "reliable notifications" on Android. The Android app takes its reminders from the web app, which hands over the next seven days while it runs: in the visible app, and in a background run about every hour (`native-shells` "Reminders scheduled on the device"). Two things make that unreliable in practice:

- **Android throttles background work for apps people seldom open.** An app in the *rare* standby bucket gets about ten minutes of jobs a day, and from Android 13 an app untouched for about eight days goes to *restricted*, where jobs run about once a day. Someone who plans on a computer and uses the phone for reminders is exactly that user: the hourly refresh stops, a reminder set on the computer never reaches the phone, and one completed there still rings. Apps the user exempted from battery optimisation are not held to these buckets, but the app never says so: the advice is buried in `docs/push-notifications.md`.
- **The refresh does not follow the reminders.** Nothing syncs right before a reminder fires (so one moved or completed elsewhere still rings) or right after (so the next ones stay as old as the last run).

UnifiedPush (`shell-push`) already makes reminders exact for those who run a distributor such as ntfy. This change is for everyone else.

## What Changes

- **Battery optimisation is named where it matters.** The Android app reports, through a new bridge capability `battery-settings`, whether Android restricts it in the background, and opens the app's system page from the visible app. Settings → Notifications shows a notice while it is restricted ("Android may hold OpenTodo back in the background, so reminders set on other devices can arrive late…") with **Allow**; it goes once the user lets the app run unrestricted. The notice does not show while UnifiedPush delivery is on, which does not depend on background runs.
- **A refresh before the next reminder.** Whenever the schedule is armed, the app also arms one inexact wake-up ten minutes before the next reminder that is more than eleven minutes away. It starts the same refresh a pushed reminder starts (sync, then the schedule and widgets handed over again), so a reminder moved or completed elsewhere is moved or dropped before it rings.
- **A refresh after a reminder fires.** Showing a reminder also starts that refresh, so the next ones and the widgets are current, and the app gets fresh data while Android lets it run (an alarm briefly lifts the limits).

Not **BREAKING**. No op, route, setting or environment variable. The bridge gains a capability and two methods, additively; older web apps ignore them and older shells do not list them.

## Out of scope

- The iPhone (`ios-push-relay`, which needs the project's Apple push key and a relay).
- A push service of the app's own, Google's Firebase messaging, or a foreground service holding a connection open: each adds a third party or a permanent notification.
- Asking for the exemption with Android's direct dialog (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`), which Google Play reserves for a few kinds of app: the app opens its system page instead.
- Widgets (a separate change).

ROADMAP item advanced: "Shells that feel native".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: "Battery optimisation is explained on Android" and "The Android schedule refreshes around reminders" (ADDED).

## Impact

- **Android:** `Bridge.kt` (capability, `batteryRestricted`, `openBatterySettings`), `MainActivity.kt` (opens the page), `Reminders.kt` (the check wake-up, the refresh after a reminder), the manifest (the check receiver). No permission.
- **Contract:** `battery-settings` in the capability enum (`mobile/contract/schema/shell.json`), regenerated files.
- **Web:** `web/src/lib/shell.ts`, `web/src/app/ShellNotifications.tsx`, two strings in every locale.
- **Docs:** `docs/push-notifications.md`, `docs/android-app.md`.
- **Server, iOS, data model:** none.
