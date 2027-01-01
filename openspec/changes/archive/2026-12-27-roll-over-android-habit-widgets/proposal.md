# Proposal

## Why

Android can keep yesterday’s check on the home screen after a clock change or a missed day alarm. A fresh publication also loses a weekly check while the goal still reads 1/1. The check, count and action need to refer to the same cycle.

## What Changes

- Redraw locally at the app’s day start, on widget setup and after restart, upgrade or clock changes.
- Use the engine’s date for the last day of a longer cycle and for the check that satisfied it. Keep progress between check-ins until the new period begins.
- Retain the date of the original check for undo. Leave the history and operation log untouched on rollover.

This advances the Android widgets in the ROADMAP.md native-surfaces work. New settings, layouts, habit types and changes to how the app scores habits are out of scope.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells` — Habit widgets follow logical days and the habit’s cycle, online and offline.

## Impact

The web publisher supplies optional dates to the Android widget. This uses the existing day alarm and dated habit operations. No new route, permission, dependency or data migration.
