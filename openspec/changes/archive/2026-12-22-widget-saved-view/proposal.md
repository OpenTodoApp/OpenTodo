## Why

People who keep their own list as a saved view (GitHub issue #3272) want it on the phone's home screen. The Android Project widget shows only projects.

## What Changes

- The web app publishes the saved list views to the widgets, each with its open tasks in the view’s own order (dashboards left out).
- The Android Project widget’s picker lists them under **Views**, after the projects; a widget showing a view opens `/views/<id>`.
- The iPhone has no Project widget yet, so it is unchanged.

## Impact

- `mobile/contract/schema/widgets.json` gains an optional `views` array; Android: `WidgetModel`, `Widgets`, `ProjectPickActivity`.
