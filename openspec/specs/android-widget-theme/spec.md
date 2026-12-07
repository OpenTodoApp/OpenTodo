# android-widget-theme Specification

## Purpose
Each Android home-screen widget follows the system light or dark theme, or a theme chosen for that widget alone, so it reads well on any wallpaper.

## Requirements

### Requirement: Widgets support System, Always light, and Always dark themes
Each Android home-screen widget MUST default to the system theme (`system`) and allow the user to choose `system`, `light` (Always light), or `dark` (Always dark) independently per widget instance in widget settings.

#### Scenario: Default widget follows system theme
- **WHEN** a widget is placed without changing its theme setting
- **THEN** `Prefs.widgetTheme(widgetId)` returns `WidgetTheme.SYSTEM` and the widget renders using default system light/dark resources.

#### Scenario: User overrides a widget to Always light or Always dark
- **WHEN** the user selects Light or Dark in a widget's settings sheet
- **THEN** that widget instance stores the override, redraws immediately with the explicit light or dark background, text, icon, and list-row colors, and leaves other widgets' themes unchanged.
