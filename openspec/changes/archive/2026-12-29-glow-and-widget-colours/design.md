# Design

## Context

The light (phone-modern-look D3) is two radial washes, 22 rem (352 dp/pt natively) tall from the top of the list, the accent at 22 % from the top start and info at 14 % from the top end. On the web app the list's top is under `[data-status-bar-backdrop]`, an opaque strip of the canvas as tall as the top inset; the washes are strongest exactly at its bottom edge. The native lists draw the light from the top of the screen.

The Android widgets draw from layouts whose colours are day/night resources; a widget set to Always light or Always dark gets fixed colours from code (`WidgetTheme.Palette`). A colour set from code for a widget that follows the system would bake in the side of the moment it was drawn (#966), which `WidgetColorTest` guards. The iPhone widgets use `.fill.tertiary` and the Calma accent. Both native apps already keep the account's theme (both sides' roles, the `theme` event of native-kit D2).

## Decisions

### D1. The light rises from the canvas

The light starts under the status bar and a vertical mask shapes it: nothing at its top, full by the title, full to the middle, gone at the bottom (web: from `top: var(--safe-top)`, `transparent 0, #000 5rem, #000 55%, transparent 100%`; native, from the top of the screen: 0.10, 0.33, 0.60, 1 of its height, `Gestures.Header.GLOW_MASK`/`glowMask`). The washes move down behind the title (web: 14 % 32 % and 92 % 36 %; native: 0.14/0.39 and 0.92/0.43) and soften to 20 % and 12 %. Chosen over no light (the look of phone-modern-look stays) and a light on projects only (Today keeps its colour). The web light takes `mask-image`; Safari supports it unprefixed since 15.4.

### D2. The widgets wear the account's theme

- **Which theme.** The one the native surfaces keep (Android `Prefs.theme`, iOS `KitTheme.current`): both sides' roles. When both sides' surface, text, muted, accent, on-accent and danger (Android) or surface, accent and on-accent (iOS) are OpenTodo's own within 3 per channel (the app reads its own theme through a probe that rounds), the widgets keep their own look, so nothing changes for the default theme.
- **Android.** `WidgetLook` = the widget's side (`WidgetTheme`) and the theme's colours. On Android 12 and later: a fixed side gets that side's colours; a widget that follows the system gets both, through `RemoteViews.setColorInt` / `setColorStateList` with a day and a night value, which the launcher resolves itself, so #966 still holds. The surface is the shape's background tinted (`setBackgroundTintList`), which keeps its corners and alpha. The ring's track is the text at the widgets' own alpha; the priority colours stay. Before Android 12 the widgets stay as they were. Colours are still set only in `WidgetTheme.kt`, never in `Widgets.kt` or `CalendarWidget.kt`.
- **iPhone.** The app writes `widget-colours.json` (each side's surface, accent and on-accent) into the App Group when the theme changes or at launch, removes it for OpenTodo's own theme, and reloads the widgets' timelines. The widget reads it: the surface as the container background (iOS 17 and later), the accent as the tint, both dynamic by the phone's side. Text stays the system's primary and secondary, which follow the same side as the surface.
- **When.** A new theme from the web app redraws the widgets on Android and reloads them on iPhone.

## Risks / Trade-offs

- A theme with a low-contrast accent on its surface is as readable on the widget as in the app; the theme editor's checks already apply to it.
- Neither app compiles in a cloud session; the Android build and unit tests run in CI's mobile jobs, the iOS ones only where a macOS runner is assigned. A look on a real phone after the merge is a task.
- Data model: none. No op, field or route. Image size and memory: unchanged.
