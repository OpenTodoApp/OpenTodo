# Native screens on by default

Step of the umbrella change `native-surfaces`, phase 7: the Native screens switch turns on by default, first for new installs, then for everyone, once its conditions hold. The switch stays as the way back.

## Why

The native frame, Today, the lists, quick add and the tablet layouts are built on Android and iOS, behind a switch that is off by default. Most people never open Settings, so they never get them.

## What Changes

- **Release A**: Native screens is on by default for a new install of the app (no stored setting). An existing install keeps its stored value.
- **Release B**, after one release of A with no regression report attributed to native screens: on for everyone who never touched the switch. Someone who turned it off keeps it off.
- The switch stays in Settings → Appearance, without "(beta)" from release B.

## Conditions before release A

- The device-check rows of `mobile/AUDIT.md` that the owner chose to skip (`native-tablet-android`, and the iPhone rows of the iOS changes) have a result.
- The tester round of the umbrella (8.5) meets D12.

Not **BREAKING**. No op field, no server change, no new environment variable.

## Out of scope

- Removing the hosted chrome: the web app keeps its own tab bar and sidebar for the switch off and for older apps.

ROADMAP.md: "Native surfaces", phase 7.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: the default of the Native screens setting.

## Impact

- Changed: the setting's default in `Prefs` (iOS) and the Android prefs, its label, `docs/android-app.md`, `docs/ios-app.md`.
