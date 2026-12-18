# Native screens on by default

Step of the umbrella change `native-surfaces`, phase 7: the Native screens switch turns on by default. The switch stays as the way back.

## Why

The native frame, Today, the lists, quick add and the tablet layouts are built on Android and iOS, behind a switch that is off by default. Most people never open Settings, so they never get them.

## What Changes

- Native screens is on for every install where the person never set the switch, new or updated. Someone who turned it off keeps it off.
- The switch stays in Settings → Appearance and works at once.

The owner chose (2026-12-18) one step instead of the two releases first planned (new installs, then everyone), and to ship without the skipped device rows of `mobile/AUDIT.md` and the tester round.

Not **BREAKING**. No op field, no server change, no new environment variable, no channel change.

## Out of scope

- Removing the hosted chrome: the web app keeps its own tab bar and sidebar for the switch off, older apps and the browser.

ROADMAP.md: "Native surfaces", phase 7.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: the default of the Native screens setting.

## Impact

- Changed: `Prefs.nativeScreens` (iOS, Android), `docs/android-app.md`, `docs/ios-app.md`, `mobile/README.md`.
