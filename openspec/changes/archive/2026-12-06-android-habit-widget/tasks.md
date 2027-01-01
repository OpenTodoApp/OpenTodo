# Tasks

- [x] Extend `mobile/contract/schema/widgets.json` with `ShellWidgetHabitHistory`, `ShellWidgetHabitHistoryDay`, `ShellWidgetHabitHistoryDayState`, `habit-check` action and optional `habitHistory` field; run `make bridge-contract`
- [x] Publish active habits and 28-day history in `web/src/lib/shellPublish.ts` (including `habitTallies` liveQuery) and update fixtures & unit tests (`cd web && npm test`)
- [x] Handle `/?habit=<id>@<YYYY-MM-DD>:check|uncheck` background actions in `web/src/lib/shellActions.ts` and `web/src/lib/shellBackground.ts`, with unit tests (`cd web && npm test && npm run build`)
- [x] Add `HabitModel.kt` (parsing + `HabitPending` optimistic state), `HabitWidget.kt` (adaptive 1×1 / wide / 2×2+ layouts), `HabitPickActivity.kt`, `Prefs` & `HiddenRun` queue integration, drawables, layouts, XML metadata, strings in every locale and `AndroidManifest.xml`
- [x] Add unit tests (`HabitModelTest.kt`, `WidgetModelTest.kt`) and verify `make android`, `make repo-check` and `make openspec-validate`
