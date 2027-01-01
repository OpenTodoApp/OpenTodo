# Proposal

## Why

OpenTodo has a local-first Habits system (daily/scheduled habits, target habits, amount habits, streaks and check-in history), and Android already offers home-screen widgets for Today, Upcoming, Inbox, Project, Calendar, Completed and Quick add — but no widget for tracking a habit directly from the home screen. People who want one-tap habit check-ins and glanceable progress on their home screen (like TickTick's and Loop Habit Tracker's resizable habit widgets) currently have to open the app every time.

## What Changes

- The web app publishes active, ungraduated habits in `publishWidget` (`habitHistory`, at most 50), each with today's check state, current streak, target/amount progress when applicable, and the last 28 days of day states (oldest first). Locked encrypted accounts publish only `id`, `checked` and `streak` (no title, unit or day history).
- The web app advertises `'habit-check'` in `actions` and handles `/?habit=<id>@<YYYY-MM-DD>:check|uncheck` in background runs (`shellActions.ts` + `shellBackground.ts`), executing `checkIn` / `uncheckToday` through OpenTodo's existing op-log habit actions so offline check-ins and external syncs converge cleanly.
- A new resizable **Habit** home-screen widget on Android (`HabitWidget`, `HabitPickActivity`, `HabitModel`):
  - Adding the widget asks which habit to track (`android:configure`, `reconfigurable`), storing the choice per widget instance in `Prefs`.
  - Adapts cleanly as the user resizes it: 1×1 compact check-in tile (whole tile toggles today) → wide/medium card with check toggle, title, streak/progress and 7-day dot strip → 2×2+ card with a 4-week (28-day) mini heatmap grid, reusing OpenTodo's widget background, day/night color resources, `WidgetActionActivity` and `HiddenRun` pipeline.
  - Tapping the check button (or whole 1×1 tile) optimistically flips today's state locally right away (`HabitPending`, 30 min TTL) and syncs via `HiddenRun`; tapping the title/card on larger sizes opens `/habits/<id>` in the app. State updates automatically whenever the app syncs or publishes from changes made on other devices, and rolls over at the app's logical `dayStart`.

Out of scope: multi-habit list widget (can follow separately using the same `habitHistory` publication); logging tiny versions, custom amounts or past-day edits directly inside the widget; iOS Habit widget (separate change using WidgetKit App Intents). No `ROADMAP.md` item; follows `android-project-widget` and `habits-home`. Nothing is **BREAKING**: `habitHistory` and `'habit-check'` are additive.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: a new "Habit widget" requirement beside the Project widget, for the Android shell.

## Impact

- Contract: `mobile/contract/schema/widgets.json` (`ShellWidgetHabitHistory`, `ShellWidgetHabitHistoryDay`, `ShellWidgetHabitHistoryDayState`, `habit-check` in `ShellWidgetAction`, optional `habitHistory` on `ShellWidgetData`) and generated TS/Kotlin/Swift files.
- Web: `web/src/lib/shellPublish.ts`, `web/src/lib/shellActions.ts`, `web/src/lib/shellBackground.ts`, plus unit tests and bridge fixtures.
- Android: `HabitModel.kt`, `HabitWidget.kt`, `HabitPickActivity.kt`, `Widgets.kt`, `HiddenRun.kt`, `Prefs.kt`, `CalendarWidget.kt`, layouts, drawables, XML metadata, strings in every locale and `AndroidManifest.xml`.
