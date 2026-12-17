# Design

## Context

Reminders reach a person in four ways. In the browser, the service worker shows a push (`web/src/push-sw.js`), and the page shows a notification while its tab is hidden on a device without push (`ReminderToasts.tsx`). The Android and iPhone apps schedule local notifications from the list the web app hands them (`shellPublish.ts` `shellReminders`, bridge `scheduleReminders`). The Android app also shows a reminder that arrives by UnifiedPush through the same notification. Every one of these plays the platform's default sound.

## Goals / Non-Goals

**Goals:**
- One switch silences reminder notifications on every device of the account.
- Native code stays free of task semantics: it reads a flag.

**Non-Goals:**
- A per-reminder choice.
- The iPhone push relay's payload.
- Location reminders.

## Decisions

### D1. One synced preference, on by default

`user_prefs.reminder_sound` is a string field: `"off"` silences, and empty or any other value reads as on and is kept, as `haptics` and `maps` do. It is a setting, not content: not encrypted, and no activity event. It is written with `mutate()` and converges by per-field last-writer-wins like every preference, offline included. The switch is a section of its own, **Sound**, on Settings → Notifications → Reminders, next to Default reminders. Both are account-wide and about reminders. The Push page holds per-device settings ("Each device decides for itself"), so the switch doesn't go there.

Considered: a per-device switch. The issue asks for reminders without sound "also on the phone", the same on every device. One account switch is less to explain.

### D2. The browser: `silent`

The service worker already reads the local preferences row for the reminder's text. While `reminder_sound` is `"off"` it passes `silent: true` to `showNotification`, and so does the page's hidden-tab notification. The browser then plays no sound and no vibration.

### D3. The native apps: a flag per handed reminder

`ShellReminder` gains an optional `silent: true` (bridge contract, additive). The web app sets it on every handed reminder while the switch is off, except an urgent one. An older app ignores the field and keeps its sound. The flag travels with the reminder rather than as a separate preference, so the native side has nothing to decide.

- **Android:** a silent reminder is posted on `reminders_quiet` ("Quiet reminders"), which has importance high (still a heads-up), no sound and no vibration. Android fixes a channel's sound when the channel is created, so a second channel is the only way. The stored schedule keeps the flag, so a reminder that arrives by UnifiedPush reads it there, as it reads `urgent`.
- **iPhone:** the local notification's `sound` is nil.

### D4. Urgent reminders keep their sound

An urgent reminder is a per-reminder request to ring as an alarm. The account switch doesn't override it on any device, and the setting's description says so.

## Data model, size

One additive string field on `user_prefs`. One optional field in the bridge contract. No dependency, no change to image size or memory.

## Interface budget

One section with one switch on a settings page. No list chrome, task properties or shortcuts.

## Risks / Trade-offs

- **The iPhone relay's pushes still sound.** The relay sends a fixed payload with `"sound":"default"`. A reminder the iPhone app had in its local schedule is shown by the app itself, so the relay mainly matters when the app had no schedule. Changing the relay's payload means a protocol change between the server and the relay, and is left out.
- **Android's channel settings win.** A person can give the Quiet reminders channel a sound in Android's settings. That is their choice.
