## Why

Two reports from the 24 December triage. On a Pixel with Android 17 (#3304) the Project widget's title, and the Today widget's header, keep what they showed before a pick in the widget's sheet, while the list below follows. A TickTick habit export (#3574) spells a weekly target "every week 3 days", which the importer warns about and imports as a plain daily habit, and writes "null" for a habit without a quote, which becomes the description.

## What Changes

- After a widget sheet that changed a choice (the Project widget's picker, the appearance sheet) closes, the widgets are drawn once more, so a home screen that put back the earlier header shows the new one.
- The TickTick habits import reads "every week N days" and "every month N days" as a target, and a quote of "null" as none. The import guide names the two TickTick settings the export leaves out.

## Impact

- Android: `Widgets.kt` (`WidgetStore.redrawAfterSheet`), `ProjectPickActivity.kt`, `WidgetThemeActivity.kt`.
- Server: `internal/importer/profile_ticktick_habits.go`; guide `docs/import.md`.
