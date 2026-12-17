# Proposal

## Why

The snooze presets (10 minutes, 1 hour, tomorrow 09:00) do not help when a reminder is needed again at a set moment, such as 16:45 today or 14:30 on Friday; today that means opening the task (issue #3123).

## What Changes

- The in-app reminder card gains **Until…** after the presets: a button on a wide window, the last item of the Snooze menu on the compact card. It opens the reminder's own date and time fields on the card, starting at the next full hour, with Snooze and Cancel. A moment already past is refused.
- The snooze is the same reminder operation as the presets (a new `fire_at`, delivered and dismissed cleared), so it syncs and fires on every device; the task's due date and deadline do not change.
- The fields load with their first use, so the shell's first load does not grow.

## Out of Scope

- An Android notification action that opens a picker from the notification shade (the other half of #3123): it stays open in the issue.
- The system notification's actions (web push): the browser offers buttons only.
- Any data, sync or API change.

## Capabilities

### Modified Capabilities

- `reminders`: "Snooze and dismiss" and "Compact in-app reminder on touch" name Until….
