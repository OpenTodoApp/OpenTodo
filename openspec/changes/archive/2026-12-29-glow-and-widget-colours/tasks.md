# Tasks

## 1. The light (D1)

- [x] 1.1 Web: `.phone-glow` starts at the top inset, rises from the canvas through a mask and softens to 20 % and 12 %. Verified: `npm test` (phoneDelight), `npm run build` in web/, and phone shots at 390 px light and dark with a 36 px top inset (before and after attached to the pull request).
- [x] 1.2 Android and iOS `PageGlow`: the same mask and washes (`Gestures.Header.GLOW_MASK`, `glowMask`). Verified: the mobile CI jobs (`:app:assembleDebug`, `:app:lintDebug`); iOS where a macOS runner is assigned.

## 2. The widgets (D2)

- [x] 2.1 Android `WidgetLook` and `WidgetTheme.appColours`: the theme's colours per side, none for OpenTodo's own; day/night colours for a widget that follows the system on Android 12+; every widget's callers. Verified: `./gradlew :app:testDebugUnitTest` in CI (`WidgetLookTest`, `WidgetThemeTest`, `WidgetColorTest`), `:app:lintDebug` (NewApi).
- [x] 2.2 Android: a new theme redraws the widgets (`Bridge`). Verified: `:app:assembleDebug` in CI.
- [x] 2.3 iOS `WidgetColours` in the App Group, `KitTheme.widgetColours`, `ShellView` saves it at launch and on a new theme; the widget's background and accent. Verified: `KitThemeTests` where a macOS runner is assigned.
- [ ] 2.4 A look on a real Android phone and iPhone with a theme of one's own, light and dark (after the merge; a cloud session has no device). Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 3. Docs, release

- [x] 3.1 Docs: the widgets sections of `docs/android-app.md` and `docs/ios-app.md`. Verified: `make docs-check`.
- [x] 3.2 Changelog fragment `changelog.d/Changed/glow-and-widget-colours.md`. Verified: `make repo-check`.
