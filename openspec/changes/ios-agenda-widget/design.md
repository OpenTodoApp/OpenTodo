# Design

## Context

The web app computes every widget's rows and hands them to the shell (`publishWidget`); widgets draw the last publication and never make a request. The publication carries tasks, but no calendar events. The device already caches events for the Calendar and Today's agenda (`today-agenda`).

## The drawings

`Proposals/ios-agenda-widget` in the workbench, `make proposal-shots NAME=ios-agenda-widget`. Each story has the medium and the large size, at 12:10.

| Story | Shows |
| --- | --- |
| A: Line | The items on a line of their project's icons, the time at the end |
| B: List | The time first, then a bar in the project's colour |

**Proposed: A.** It leaves more room for the title (B cuts "Get three quotes for the kitchen" in the drawing), and it matches the Day line proposed in `calendar-timeline`. B is closer to the app's agenda rows. The maintainer has not chosen yet; nothing is built before that.

The drawings colour the circle by project for simplicity. The build uses the widgets' existing priority circle ("Widget rows like the app's").

## Decisions

### D1: The web app decides the items, the widget decides the moment

The publication has an ordered list of items for three days, each with its day, start and end. The widget only leaves out what the clock has passed, so it needs no task rules in Swift. Three days, because iOS decides when the app may refresh in the background, and a phone left alone overnight has to show the right day in the morning.

*Rejected:* publishing "what is next" (wrong an hour later); the widget reading the iPhone's own calendars (it would miss OpenTodo's calendars and ask for a new permission).

### D2: The order

1. Today's timed items that are not over, by start.
2. Today's open tasks that are left: overdue, their time has passed, or they have no time.
3. Tomorrow's timed items, with the weekday.

So the widget leads with what comes next, and an unticked task never disappears because its hour went by. The header counts today's open tasks, as the Today widget does, so what does not fit is still counted. All-day events are named in the header's line and take no row.

*Rejected:* strict time order (in the medium size, two missed tasks would hide the next meeting); a heading per group (the medium size holds three rows).

### D3: Which events

Those of Today's agenda: enabled subscriptions, without the ones hidden from Today on this device. Adding the widget is the choice to see events there, so it does not depend on Today's "Show calendar events". With Calendar off in the workspace, or no calendar, the widget shows tasks alone and links to Today.

Titles only: no location, notes or attendees in the publication, because the widget does not draw them.

### D4: Freshness

The background refresh asks for events when the device knows a calendar, under the existing 10-minute cache rule. It adds no request of its own outside that run. Events older than a day still show, as they do in the app offline.

### D5: Taps

A task opens `opentodo://day/<date>?task=<id>`, which the app opens as `/day/<date>?task=<id>`, so Back returns to that day. This follows the rule of [#3474](https://github.com/OpenTodoApp/OpenTodo/pull/3474) and needs it merged first. Events and the header open `opentodo://day/<date>`.

### D6: Ticking

The Today widget's `CompleteTaskIntent`, queue and 30-minute rule, naming the occurrence (`complete-on`). A task ticked in one widget is hidden in both, because they share the queue.

### D7: WidgetKit's timeline

One entry when the widget reloads, one at each start and end of a published item, and one at the start of each published day: at most 60, no per-minute entries. The widget shows clock times, not countdowns.

## Data model impact

None: no op field, table, route or synced preference.

Contract, additive: `ShellWidgetData.agenda`, optional, with an array of `ShellWidgetAgendaItem` (`kind` task or event, `id`, `title`, `date`, `start`, `end`, `allDay`, `due`, `priority`, `icon`, `hue`), at most 60 items. `x-since` is the next contract version, and the web app sends it only to a shell that reports that version. `device-calendars` also raises the version; whichever ships second takes the number of the release it is in.

## Interface budget (`docs/interface-guide.md`)

No web screen changes. The widget has one line above its rows and no button beyond the circles. The line is new to the widgets; if A is chosen it gets a row in `docs/design-decisions.md`.

## Size and memory

No dependency; the image and the server do not change. The web app's first load has about 0.3 KB of its budget left, so the agenda's code is imported only inside a shell that knows it; `make bundle-budget` checks it. At most 60 items add about 10 KB to the file the widget reads.

## Risks

- **Event titles on the Home Screen.** Others can see them there. It takes adding the widget, and a locked encrypted account shows none.
- **Stale events.** iOS may not refresh for hours. The Today widget has the same limit.
- **Icons.** The widget needs the project icons natively. One it does not have falls back to a plain dot in the project's colour.
