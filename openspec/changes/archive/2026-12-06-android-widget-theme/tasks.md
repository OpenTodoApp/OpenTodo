# Tasks

- [x] Add `WidgetTheme` model, light/dark palettes, `RemoteViews` styling helpers, and `WidgetThemeSelector` composable.
- [x] Persist per-widget theme (`system` default, `light`, `dark`) in `Prefs` and clean up on widget deletion.
- [x] Add `WidgetThemeActivity` and `xml-v31` `reconfigurable|configuration_optional` metadata for Today, Upcoming, Inbox, Calendar, Completed, and Quick Add widgets.
- [x] Embed `WidgetThemeSelector` in `ProjectPickActivity` (using OpenTodo's Native Kit `Sheet`) and apply `WidgetTheme` across all widgets and list row factories.
- [x] Add translations across all 7 Android locales and JVM unit tests (`WidgetThemeTest`).
