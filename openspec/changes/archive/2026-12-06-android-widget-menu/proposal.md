# Change: Overflow menu on Android list widgets

## Why

Home-screen list widgets show a "Updated …" timestamp in their header, but users have no way to manually trigger a refresh or jump straight to widget settings from the widget itself (especially on launchers that hide the widget reconfigure handle).

## What Changes

- Add a `...` overflow button (`ic_more_horiz`) in the upper-right corner of Android list widgets (`TodayWidget`, `UpcomingWidget`, `InboxWidget`, `ProjectWidget`, and any additional list widgets that display the refreshed-at header).
- Tapping `...` opens a lightweight native-kit `WidgetMenuActivity` sheet over the Home Screen (no `MainActivity` loaded behind it) offering:
  - **Refresh**: immediately runs a background widget refresh (`HiddenRun.enqueueOnce`) and closes cleanly.
  - **Widget settings**: shown whenever the widget declares an Android `APPWIDGET_CONFIGURE` activity (such as `ProjectWidget` or configurable view widgets), opening that widget's configuration sheet for the exact `appWidgetId`.
  - **Open in OpenTodo**: opens the widget's corresponding view in `MainActivity`.
