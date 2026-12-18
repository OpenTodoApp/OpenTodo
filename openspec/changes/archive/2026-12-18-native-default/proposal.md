# Native screens always on

Step of the umbrella change `native-surfaces`, phase 7. The owner chose (2026-12-18) to make native screens a feature of the apps, not an option: the Android and iOS apps always draw them, and the Native screens switch goes away.

## Why

The native frame, Today, the lists, quick add and the tablet layouts are built on Android and iOS, behind a switch that is off by default. Most people never open Settings, so they never get them, and two ways of drawing the same screens double what every change has to keep working.

## What Changes

- The Android and iOS apps draw native screens on every install, whatever was stored before.
- The web app shows no Native screens row for an app that has them on. An older app that still reports them off keeps the row while it is off, so its person can still turn them on; once on, the row goes.
- The docs drop "(beta)" and the switch.

This replaces the earlier plan of two releases (on for new installs, then for those who never set the switch) and its conditions: the owner accepted shipping without the skipped device rows of `mobile/AUDIT.md` and the tester round.

Not **BREAKING**. No op field, no server change, no new environment variable, no channel change (`frame-setting` stays in the contract for older apps; the new apps ignore it).

## Out of scope

- Removing the hosted chrome: the web app keeps its own tab bar and sidebar for older apps and the browser.
- Removing `frame-setting` from the channel contract.

ROADMAP.md: "Native surfaces", phase 7.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: the Native screens setting becomes a fixed part of the apps.

## Impact

- Changed: `Prefs.nativeScreens` (iOS, Android), the Native screens row in `web/src/app/AppearanceSection.tsx`, `docs/android-app.md`, `docs/ios-app.md`, `mobile/README.md`.
