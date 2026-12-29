# Proposal

## Why

A user survey (December 2026) asked for better Android widgets, and #3601 asks for task names in the Calendar widget. Today the widget marks a day with a dot: it says *that* something is due, never *what*. The iPhone has no Calendar widget at all. People who plan by the month want to read the next weeks at a glance, as Month does in the app.

## What Changes

- **Names in the month (Android).** Each cell of the current month lists the first titles of its day on a light chip in the project's colour, as many as the widget's height allows (up to three), then "+N" for the rest. A tap on a title opens the task over that day; a tap elsewhere in the cell opens the day as before. A widget too small for titles keeps the dots.
- **Show completed.** The widget's sheet gains "Completed tasks: Hide / Show". Shown, a day lists its completed tasks after the open ones, crossed out and faded, and counts them in "+N".
- **Background (Android, every widget).** The widget sheet gains "Background: 100% 75% 50% 25% 0%", each widget its own, for widgets that sit over a wallpaper. Android 12 and later; older versions keep a solid background.
- **Calendar on the iPhone.** A Calendar widget in medium (this week and the next) and large (the month) sizes, with the same names, "+N", taps and "Show completed" setting. iOS draws its own clear and tinted Home Screens, so there is no background setting there.
- **Bridge (additive):** `calendar.items` (per day of this month's and next month's grids, the first three tasks: `id`, `title`, `color?`, `done?`) and `calendar.done` (completed per day up to today). Older shells ignore them; a newer shell on an older web app keeps the dots.

Not **BREAKING**: no op, route, setting on the server or environment variable.

## Out of scope

Holidays and other calendars in the widget (#3601, a new feature), events from connected calendars, arrows to later months on the iPhone (WidgetKit has no in-place navigation without the app), and the iPhone Upcoming widget.

ROADMAP item advanced: "Shells that feel native".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: "Task names in the Calendar widget", "A widget's background" and "Calendar widget on the iPhone" (ADDED).

## Impact

- Contract: `mobile/contract/schema/widgets.json` (`ShellWidgetCalendar.items`, `done`, `ShellWidgetCalendarItem`), generated code, widget fixtures.
- Web: `web/src/lib/shellPublish.ts` (`calendarTitles`, `widgetCompleted`).
- Android: `CalendarModel.kt`, `CalendarWidget.kt`, `WidgetTheme.kt`, `WidgetThemeActivity.kt`, `Prefs.kt`, two cell layouts, strings.
- iOS: `OpenTodoWidget/CalendarWidget.swift`, `WidgetPublication.swift` (`Month`, `dayLink`), `AppModel.swift` (`day`, `upcoming` links), strings.
