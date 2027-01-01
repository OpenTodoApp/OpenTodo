# Proposal

## Why

A checked tile can return to empty after a refresh. The background run can acknowledge a no-op, or a stale publication can replace a newer check. A tap should stand for the exact day and action shown.

## What Changes

- Confirm the dated state or amount before acknowledging a tap. Match the receipt to the queued action.
- Keep a refresh from replacing a newer check and allow an unsent local save to sync without applying the tap again.
- Cover delayed startup, a stale handover and the server result in tests.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells` gains precise confirmation rules for Android habit actions.

## Impact

This follows up on the Android Habit widget. It adds no ROADMAP.md item, API, dependency, op field, setting or layout. Notification actions and watch controls are out of scope.
