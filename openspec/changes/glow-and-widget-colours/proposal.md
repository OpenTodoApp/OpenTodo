# Proposal

## Why

An app user who moved over from TickTick, with a grayscale theme of their own, sent two pieces of feedback on the phone:

1. **The light at the top of Inbox, Today and Upcoming ends in a line under the status bar.** On a phone the page paints the status bar's strip with the canvas (an opaque backdrop, GitHub issue 999), and the light (`.phone-glow`) starts right under it with its strongest wash, so the strip's edge shows as a break. It happens with OpenTodo's own theme too. Projects, which has no light, looked cleaner to them.
2. **The home-screen widgets ignore the theme.** The Android widgets have fixed colours, light or dark; the iPhone widgets use the Calma accent and the system's fill. Beside a widget of another app that follows the phone's colours, OpenTodo's stands out.

The maintainer looked at three variants of the light (rises from the canvas, none, only on projects) and two of the widgets (the app's theme, the phone's Material You colours) and chose **the light rising from the canvas** and **the app's theme on the widgets**, on Android and iPhone.

## What Changes

- **The light rises from the canvas.** On the web app's phone lists and on the native lists of the Android and iPhone apps, the light starts under the status bar, rises from the canvas to full by the title and fades out before the first rows, a little softer (the accent at 20 %, info at 12 %). Its top edge is the canvas, so no line shows where the status bar ends. A project's or label's colour still takes the accent's place.
- **The widgets wear the account's theme.** When the account's theme is not OpenTodo's own on either side, the widgets take its colours: on Android 12 and later the surface, text, muted text, accent and danger of the side they show (light, dark, or the phone's side for a widget that follows the system, which the launcher switches itself); on iPhone the surface (iOS 17 and later) and the accent, following the phone's side. With OpenTodo's own theme, on older Android versions, and before the app has received a theme, the widgets look exactly as before. A new theme redraws the widgets.

Out of scope: Material You colours on the widgets (the alternative not chosen); a per-widget choice between the theme and the widgets' own look; the Apple Watch complications and the Lock Screen widgets, which the system tints; the priority colours, which stay the widgets' own. No ROADMAP.md item: an enhancement from user feedback. Nothing is **BREAKING**: no op, route, field or variable is added; the theme the widgets read is the one the native surfaces already keep.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `phone-ui`: "The look of the phone lists" says where the light starts.
- `native-shells`: a new requirement, "The widgets wear the account's theme".

## Impact

- Web: `.phone-glow` in `web/src/index.css`.
- Android: `PageGlow` (`kit/Chrome.kt`, `kit/Gestures.kt`); `WidgetTheme.kt` (the widget's look from the kept theme, colours with a day and a night value on Android 12+), `Prefs.widgetLook`, the widgets' callers, `Bridge` (a new theme redraws the widgets); `WidgetLookTest`.
- iOS: `PageGlow` (`Kit/Chrome.swift`, `Kit/Gestures.swift`); `WidgetColours` (shared with the widget extension, a file in the App Group), `KitTheme.widgetColours`, `ShellView`; the widget's `WidgetBackground` and accent; `KitThemeTests`.
- Docs: the widgets sections of `docs/android-app.md` and `docs/ios-app.md`. Changelog fragment.
