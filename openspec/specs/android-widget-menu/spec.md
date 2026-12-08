# android-widget-menu Specification

## Purpose
Every Android list widget has a menu at its top for refreshing it, changing its settings and opening it in the app.

## Requirements

### Requirement: List widgets expose a header overflow menu
Every Android list widget that shows the `updated` timestamp MUST display a `...` overflow button in its upper-right header corner that opens a floating menu over the Home Screen without loading the main web view.

#### Scenario: User refreshes a list widget manually
- **WHEN** the user taps `...` in the upper-right corner of a list widget and chooses Refresh
- **THEN** the app schedules an immediate background widget refresh (`HiddenRun.enqueueOnce`) and dismisses the menu without opening `MainActivity`.

#### Scenario: User reconfigures a configurable list widget
- **WHEN** the user taps `...` on a list widget whose `AppWidgetProviderInfo.configure` is set and chooses Widget settings
- **THEN** the app launches that widget's configuration activity with `AppWidgetManager.EXTRA_APPWIDGET_ID` set to the widget's id.
