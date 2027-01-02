# Proposal

## Why

A person working through a short list can keep it at hand in the Android notification shade. They should be able to check a task or add another without first finding a launcher widget.

## What Changes

- Pin one list on this phone from Today, Upcoming, Inbox, a project or a saved list view. Change or remove it from the notification or settings.
- Show a silent, private summary and up to five rows from the same publication as the home-screen widgets. Reuse their links and completion queue.
- Hide content when locked, stop on sign-out, and keep the selection only on this device. Continue to offer the Android Quick Settings tile.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells` — an optional Android notification with a device-local list choice and bounded, verified actions.

## Impact

Advances the `native-surfaces` and `android-quick-add-notification` roadmap work. Uses the existing task engine and Android notification permission. No new service, dependency, server API, schema or operation. Notifications for reminders, iOS and Wear OS are out of scope.
