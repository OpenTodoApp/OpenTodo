## Why

Settings → Appearance → Text size (issue 1414) scales the web app's root font size only. Since native screens became the default in 1.24.0, the iPhone and Android apps draw their lists, list header, sidebar and quick add natively, and those follow only the phone's own text size (Dynamic Type, font scale). Picking Large, Larger or Largest changes the web pages and leaves the native screens as they were, against the requirement "Text size per device", which says the setting scales all of the app's type and overrides the phone's. Reported by a user on Discord; GitHub issue 3828.

## What Changes

- The `theme` event to the native shells gains an optional `textScale`: this device's explicit step (1.125, 1.25, 1.5), absent at Default. Additive to the bridge contract; an older shell ignores it.
- The web app sends the theme again when the text size changes.
- iOS: the kit's type uses the exact scale instead of Dynamic Type, and the native screens get the nearest Dynamic Type size, so system type and the layouts that change with the size follow too. Quick add's field uses the same scale.
- Android: the kit's surfaces get the scale as their font scale (`LocalDensity`), so every `sp` follows it; existing caps (the Today strip) still apply.
- Both shells keep the last theme, so the size is right from the first frame on the next start.

Out of scope: the theme's list text size (`listSize`), which the native screens do not use yet; widgets and the Watch, which keep the system's size. No ROADMAP.md item; a bug fix. Not **BREAKING**: no op, no environment variable.

## Impact

- `mobile/contract/schema/theme.json` and the generated TypeScript, Kotlin and Swift; fixtures `theme-*.json`.
- `web/src/lib/theme/nativeRoles.ts`, `web/src/app/ShellChannelHost.tsx`.
- iOS `Kit/Kit.swift`, `Kit/Theme.swift`, `Surfaces/Add/QuickAddSheet.swift`; Android `kit/Kit.kt`, `kit/Theme.kt`.
