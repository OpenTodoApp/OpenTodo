# Reminders in the app: a switch per device

## Why

GitHub issue #3261: someone who gets reminders as push notifications on a phone also sees the card in the corner of the app, on the phone and on the desktop app. They want to turn the card off on a device without losing the push notifications.

## What Changes

- Settings → Notifications → Reminders gets an **In the app** section with one switch, **Reminders in the app**, on by default. It is stored on the device (device meta), not synced.
- Off, no reminder card shows on that device. Push notifications, and the system notification a hidden tab shows on a device without push, are not affected. Reminders still fire, can be snoozed or dismissed from a notification or the task, and the watcher keeps running.
- Chosen by pixari on 2026-12-20 ("Sì, in Notifiche").

No op field, no route, no environment variable.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `reminders`: in-app delivery can be turned off per device.
