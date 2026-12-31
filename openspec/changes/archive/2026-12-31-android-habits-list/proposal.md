# Proposal

## Why

Checking several habits currently takes a separate widget for each. The Today widget already has a compact way to show progress and a scrollable list.

## What Changes

- Offer a Habits widget alongside the single Habit widget in #2650. Use the Today header, progress ring, refresh menu, colours and opacity.
- Keep checked habits in place for undo. Show one row per published habit and preserve the original cycle and offline handling.
- Let the plus button open the existing new habit form. It never submits a task.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells` — an Android list of the device’s published habits, with the same check-in behaviour as the single widget.

## Impact

Advances the `habits-complete` and `native-surfaces` roadmap items. Reuses the existing publication, queue, storage and Android widget layouts. No new dependency, server API, operation or setting. Alarm policy, reminder delivery, Wear OS and changing eligibility rules are out of scope.
