# Change: Per-widget theme override on Android (System / Light / Dark)

## Why

Home-screen wallpapers often have bright or dark areas that clash with the phone's global light/dark mode. Users want each Android home-screen widget to follow the system theme by default while allowing an explicit per-widget override to Always light or Always dark in widget settings.

## What Changes

- Store a per-widget theme preference (`system`, `light`, `dark`; default `system`) in `Prefs` (cleared when a widget is deleted).
- Add a Native Kit 3-way theme selector (**System** · **Light** · **Dark**) to widget configuration screens (`ProjectPickActivity`, and a dedicated `WidgetThemeActivity` for reconfiguring Today, Upcoming, Inbox, Calendar, Completed, and Quick Add widgets on Android 12+ via `reconfigurable|configuration_optional`).
- Apply the chosen light or dark palette (background drawable, text/muted/accent/overdue colors, and icon/ring tints) when rendering each widget and its `RemoteViewsFactory` list rows, while keeping the launcher's native `values`/`values-night` resolution untouched when `System` is selected.
