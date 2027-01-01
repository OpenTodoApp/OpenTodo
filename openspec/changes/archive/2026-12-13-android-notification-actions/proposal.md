# Change: Configurable Android reminder notification actions

## Why

Android reminder notifications currently show a fixed set of buttons (`Done`, `10 min later`, `Dismiss`). Users often prefer different snooze intervals (30 min, 1 hour, 3 hours, tomorrow morning) or want to hide buttons they never tap.

## What Changes

- Provide editable suggested times inside Snooze until… in a Native Kit sheet with separate date and time controls.

- Support an optional `until` timestamp query parameter on `/?reminder=<id>&action=snooze&until=<ms>` in `web/src/lib/shellActions.ts`, passing it to `snoozeReminder(id, until, now)`.
- Store a device-local list of 1–3 chosen reminder actions (`NotificationActions`) on Android (`Done`, `10 min`, `30 min`, `1 hour`, `3 hours`, `Tomorrow 9:00`, `Dismiss`).
- Render the user's chosen buttons on reminder notifications in `Reminders.kt` and handle custom snooze durations cleanly (re-arming the local alarm immediately and syncing via `HiddenRun`).
- Provide a Compose Native Kit configuration sheet (`NotificationActionsActivity`) reachable from in-app **Settings → Notifications**.

- Allow each slot to use a fixed action or a native date and time picker. Location notifications and the full-screen alarm controls are out of scope. This extends Android reminders without a separate roadmap item.

## Impact

- Affected specs: `native-shells`
- The optional snoozeUntil capability in the widget publication gates absolute targets. No new dependency or op field.
