# Proposal

## Why

Every reminder makes a sound. Sometimes that is not wanted, and a person should be able to get their reminders silently, on the phone too ([#3005](https://github.com/OpenTodoApp/OpenTodo/issues/3005)). The issue asks for a "No sound" checkbox on each reminder. This change ships the smaller version first: one account-level switch that covers every device.

## What Changes

- **Reminder sound**, an account-level switch in Settings → Notifications → Reminders, on by default. It is a synced user preference (`user_prefs.reminder_sound`), written through ops like the other preferences.
- **Off, in the browser and the installed web app:** reminder notifications are shown with `silent: true`. This covers the service worker's push notifications and the page's own notification while the tab is hidden.
- **Off, in the Android app:** reminders are posted on a second channel, "Quiet reminders", which has no sound and no vibration. Android fixes a channel's sound when the channel is created, so the existing Reminders channel can't be changed.
- **Off, in the iPhone app:** local reminder notifications are scheduled without a sound.
- **Urgent reminders keep their sound**: an urgent reminder is a per-reminder request to ring.
- The web app decides, and the native apps only read it. Each reminder handed to a native app carries `silent: true` while the switch is off. This is an optional field added to the bridge contract.

Out of scope:
- **Per-reminder "No sound".** If the account switch isn't enough, it can come later.
- **Pushes the iPhone push relay sends** (`internal/pushrelay/apns.go`). Their payload always asks for the default sound, so a reminder delivered by the relay while the app had no schedule still sounds.
- **Location reminders**, which keep their sound.

Advances #3005; no ROADMAP item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reminders`: a Reminder sound preference that silences reminder notifications on every device.

## Impact

- `internal/sync/ops.go` (`user_prefs.reminder_sound`, additive) and the generated op schema.
- `web/src/lib/reminderSoundPref.ts`, `web/src/app/DefaultRemindersSettings.tsx`, `web/src/lib/settingsCopy.ts`, `web/src/app/settingsIndex.ts`, `web/src/push-sw.js`, `web/src/app/ReminderToasts.tsx`, `web/src/lib/shellPublish.ts`, and translations.
- `mobile/contract/schema/reminders.json` (`silent`) and the generated Kotlin and Swift types; `mobile/android` (Quiet reminders channel) and `mobile/ios` (no sound).
- No dependency and no new environment variable.
