# Proposal

## Why

The Calendar already puts tasks and calendar events together, but it is a planning tool more than a view of the day to work from. A block cannot be ticked off with the pointer in the hour grid: it has to be selected, then completed with a key or opened. On a phone, a day with five things in it is mostly empty hours. Three days at once exist only on a phone, behind "Time grid" in the Week's menu.

Apps such as [Structured](https://structured.app/) show a day as one line of things to do, with the free time between them, each ticked off where it stands. That suits one day well. It does not suit several days side by side, which need a shared scale of hours: the drawings show titles cut off at three days on a phone.

## What Changes

- **The day as a line.** Day gains a second look: the day's tasks and events in time order on one line, each as tall as it is long, with the free time between them, the current time, and the tasks without a time above. It is the default below 640 px. From 640 px the hour grid stays the default. **Time grid** in Day's menu switches between the two at every width, kept on the device.
- **3 days.** A new Calendar mode between Day and Week, at every width: three consecutive days on the hour grid from the anchor day, moving three days at a time. It replaces the phone Week's "Time grid" choice, and a device that had it on opens 3 days instead.
- **Tick off in the grid.** A task's block in Day, 3 days and Week gets its completion circle where the block has room for it. The phone's Week agenda already has one.

Planning stays on the hour grid: placing a task, dragging from the planning list and a re-plan preview show the grid in Day while they last.

No op field, API route, environment variable or dependency. Not **BREAKING**.

## Out of scope

- **Home screen widgets.** An iPhone agenda widget needs calendar events in the data the app publishes to its widgets, so it is its own change. Its drawings are in the same proposal file ("Widget A", "Widget B").
- **A native Swift or Kotlin calendar.** The Calendar stays the web view in both apps, so they get this with the web app.
- **Dragging on the line.** It has no scale of hours to drop on; Time grid does.
- **Month, Quarter and Plan**, apart from the new entry in the range switch.
- **Whether completed tasks show.** "Show completed tasks" decides, as today.

## Roadmap

No row in `ROADMAP.md` yet; the maintainer adds one if the change is accepted. It extends time blocking (`time-blocking`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `time-blocking`: adds the day as a line, 3 days and the circle in a block; the Calendar's modes and the phone's Week and chrome follow.
- `quarter-view`: the range switch and the phone's view menu list 3 days.

## Impact

- **Code:** `web/src/app/CalendarView.tsx`, `CalendarRange.tsx`, `calendar/DayColumn.tsx`, a new lazy `calendar/DayLine.tsx`, `lib/calendarMode.ts`, `lib/calendar.ts` (device preferences), `router.ts` and `lib/shortcuts.ts`.
- **Data:** none. Ticking is the existing completion op.
- **Docs:** `docs/time-blocking.md`.
