# Design: Per-widget theme override on Android

## D1. Per-widget storage

Each widget instance stores its theme wire value (`"system"`, `"light"`, `"dark"`) in `Prefs` under `widgetTheme:<appWidgetId>`. `"system"` (default) removes the key so existing widgets need no migration. Deleting a widget removes its key.

## D2. RemoteViews palette override

Android launchers resolve `@color/*` and `@drawable/*` inside `RemoteViews` using the system night mode. When a widget's theme is `SYSTEM`, OpenTodo leaves the XML defaults untouched so the launcher tracks system theme toggles live. When set to `LIGHT` or `DARK`, `WidgetTheme` applies explicit `values/colors.xml` or `values-night/colors.xml` colors via `setInt(..., "setBackgroundResource", ...)` (`widget_background_light` / `widget_background_dark`), `setTextColor`, and `setInt(..., "setColorFilter", ...)` on monochrome widget icons, both in the widget container and in each `RemoteViewsFactory` (passed `EXTRA_APPWIDGET_ID` so every widget instance gets its own theme).

## D3. Reconfiguration UI

- `WidgetThemeSelector` is a reusable Native Kit segmented control (`System` · `Light` · `Dark`) embedded in widget configuration sheets (`ProjectPickActivity`, and any custom widget config sheets).
- `WidgetThemeActivity` hosts `WidgetThemeSelector` inside a Native Kit `Sheet` for widgets without other settings (`TodayWidget`, `UpcomingWidget`, `InboxWidget`, `CalendarWidget`, `CompletedWidget`, `QuickAddWidget`), declared via `xml-v31` with `widgetFeatures="reconfigurable|configuration_optional"` so placing those widgets stays one-tap while long-press → Reconfigure (or a widget overflow menu) opens theme settings.
