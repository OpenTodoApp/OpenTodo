## ADDED Requirements

### Requirement: Task names in the Calendar widget
The web app SHALL publish with the Calendar widget's data, for each date of the current month's and the next month's grids, the first open tasks of that day (at most three, timed tasks first by time, then by priority, then by title), each with its id, title and project colour, followed by that day's completed tasks up to three in all, and the number of tasks completed on each day up to today. While an encrypted account is locked it SHALL publish neither. The Android Calendar widget SHALL list in each cell of the shown month the titles that fit its height, up to three, each on a chip in its project's colour, then "+N" for the day's other tasks; a widget too small for titles SHALL keep the marks. A tap on a title SHALL open the task over that day, and a tap elsewhere in the cell SHALL open the day as before. Completed tasks SHALL appear only when the widget's "Completed tasks" setting is Show, crossed out after the open ones, and SHALL count in "+N" only then.

#### Scenario: Names in the month
- **WHEN** the 18th has "Dentist" at 09:00, "Order seeds" and three more open tasks, and the Calendar widget is tall enough for two titles
- **THEN** the 18th's cell lists "Dentist", then "Order seeds", then "+3"

#### Scenario: A title opens its task
- **WHEN** the user taps "Dentist" in the 18th's cell
- **THEN** the app opens the task over the 18th's day

#### Scenario: Completed tasks shown
- **WHEN** the widget's Completed tasks setting is Show and yesterday had one open and two completed tasks
- **THEN** yesterday's cell lists the open task, then the completed ones crossed out

#### Scenario: Locked account
- **WHEN** the account is encrypted and the device is locked
- **THEN** the Calendar widget lists no titles

#### Scenario: An older web app
- **WHEN** the publication carries no titles
- **THEN** the Calendar widget shows the marks as before

### Requirement: A widget's background
Each Android widget's sheet SHALL offer "Background" at 100%, 75%, 50%, 25% and 0%, kept per widget beside its theme, applied to the widget's surface in light and dark; on Android versions before 12 the background SHALL stay solid. Removing a widget SHALL forget its choice.

#### Scenario: A see-through widget
- **WHEN** the user picks 50% in a Today widget's sheet on Android 14
- **THEN** that widget's background lets the wallpaper show through at half opacity, and another Today widget keeps its own

### Requirement: Calendar widget on the iPhone
The iOS app SHALL offer a Calendar widget in the medium size (this week and the next) and the large size (the current month starting on the app's first day of the week), today marked, each day's titles and "+N" as on Android, and a "Show completed" setting per widget. It SHALL read only the publication the app stores in its app group and never make a request. A tap on a title SHALL open the task over its day, a tap elsewhere in a day SHALL open that day, and while the current workspace has Calendar switched off both SHALL open Upcoming instead. Before the app has published, the widget SHALL ask the person to open the app.

#### Scenario: The month on the Home Screen
- **WHEN** the user adds the large Calendar widget and the app has published
- **THEN** the widget shows the current month with today marked and the first titles of each day

#### Scenario: Calendar off in the workspace
- **WHEN** the workspace has Calendar switched off and the user taps a day
- **THEN** the app opens Upcoming
