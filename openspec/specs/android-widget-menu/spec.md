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

### Requirement: Overflow menu follows its button

The widget overflow menu SHALL appear in its final position beside the button that was tapped, without an entrance animation or dimming the launcher. It SHALL stay within the available screen space.

#### Scenario: Open and dismiss the menu
- **WHEN** a user taps a list widget’s overflow button
- **THEN** the menu appears directly below the button with their right edges aligned where space permits, without sliding or fading in, and tapping outside dismisses it

#### Scenario: Button near the bottom edge
- **WHEN** there is too little space below the button
- **THEN** the menu opens above the button within the visible window

#### Scenario: Widget host omits the button bounds
- **WHEN** the widget host starts the menu without supplying the button bounds
- **THEN** the menu remains available at the upper-right edge of the usable window
