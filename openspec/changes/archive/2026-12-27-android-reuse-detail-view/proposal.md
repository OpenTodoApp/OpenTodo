## Why

Android reloads a working page when a person taps a task or habit in a widget or opens a reminder. That repeats startup and can wait for the account check again, even if the destination is already on the phone.

## What Changes

- Reuse the ready page for ordinary task and habit links on the configured server.
- Preserve the widget list as the return destination and keep the existing load path for an unavailable page.
- Keep sign-in, quick add, notification actions and other commands on their existing paths.

This improves the native surfaces in ROADMAP.md without introducing a screen or setting.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells` — Android can open a widget or reminder destination in the running document.

## Impact

Android uses the existing version 2 navigation channel. No permission, dependency, server change, new bridge field or operation.
