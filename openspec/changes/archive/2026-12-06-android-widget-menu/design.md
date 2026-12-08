# Design: Android list widget overflow menu

## D1. RemoteViews header affordance

List widgets that render the `updated` timestamp in their header add a compact 44dp `...` (`id/more`) `ImageView` with `@drawable/ic_more_horiz` in the upper-right corner, immediately to the right of the `+` quick-add button (when present).

## D2. Floating Native Kit context sheet (`WidgetMenuActivity`)

Because Android `RemoteViews` cannot host a `PopupMenu` directly inside the launcher process, tapping `...` fires a non-exported `PendingIntent` targeting `WidgetMenuActivity` (`Theme.OpenTodo.Picker`, `excludeFromRecents="true"`, `noHistory="true"`, `taskAffinity=""`).

The sheet resolves `AppWidgetManager.getInstance(this).getAppWidgetInfo(widgetId)?.configure` dynamically:
- **Refresh** always calls `HiddenRun.enqueueOnce(applicationContext, refreshPath)` (when a server is configured) and closes immediately.
- **Widget settings** is shown whenever `configure != null`, launching that exact `ComponentName` with `AppWidgetManager.EXTRA_APPWIDGET_ID = widgetId`.
- **Open in OpenTodo** opens `WidgetStore.openIntent(this, openPath)` so non-configurable list widgets still have a useful secondary action.
