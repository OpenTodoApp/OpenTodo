# Design

## Context

The Upcoming widget draws what the web app publishes with `publishWidget` (native-shells D6, android-upcoming-calendar-widgets D1): rows in day order, each with the day it is listed under. The web app is the engine and the only place that knows what Upcoming contains (mobile/README.md, "one engine, native surfaces"), so following the person's Upcoming options is a change of what it publishes. The Android shell only learns to draw the new parts.

## Decisions

### D1. The options the account chose

`publishToday` reads the user's preferences row it already reads, and `shellUpcoming` takes them as options:

- Start with Today (`upcoming_today`, upcoming-start-with-today D1): Today's tasks lead, each listed under today. They come in the order of Upcoming's Today groups (upcoming-start-with-today D2, builtin-view-options D4): Earlier, the day (with day parts on, by part), This Evening, Blocked, each group in Today's chosen order, Earlier and Blocked keeping Today's default under Manual order (day-manual-order D1). The widget has one heading for all of them, "Today"; Today's own grouping choices (by project, priority…) are not drawn, the order is kept. They are counted, as the page counts them.
- The order of each day from Tomorrow on: Upcoming's Display options through `upcomingDayOrder`, the function the page's `listGroups` now calls too, so both read the same order: the chosen order, Manual order being the shared day order (`today_manual_order` read with `orderRank`), by part of the day while day parts are on. A calendar slot's start and a custom field's order are not known to the publisher; they read as the page's Due date order without them.
- Tasks assigned to others (`today_assignees` "all"): listed, as the page lists them.

These are synced preferences: they reach the widget on every device of the account, offline included, through the publication that follows any change to the preferences row.

### D2. Show repeating occurrences, on this device

The switch is per device, in the web view's storage, which is the app's own; the widget follows the switch of the phone it is on. With it on, the publication adds the projections the page shows (series-occurrences D4: `projectedOccurrences` of the series among the widget's tasks, the 14 days after today), each after its day's tasks, a day with projections only in its place by date. A projected row carries `projected: true`, the series' task as `id` (a tap opens it), its own date as `date` and `due`, the title, time, project and priority. It is outside `count`, as on the page, and is read-only: no circle.

The switches move from `app/calendar/projectionSwitches.tsx` to `lib/projectionSwitches.ts` so the publisher reads one without loading the menu item; the app module re-exports them. The publisher subscribes to the switch, so turning it on or off republishes.

### D3. Older shells

`projected` is an optional field: the contract stays additive and its version does not change. A released Android app ignores it and draws a circle on a projected row. Its tick sends `<id>@<date>` with the projection's own date; the web app completes a tick only while the task is due on that day (android-upcoming-calendar-widgets D6), so nothing is completed and the row shows again within 30 minutes. A released app also writes today's heading as a date. Both are acceptable until it updates; no version check is needed.

### D4. Android

`WidgetModel.Row.projected`; `more` counts the published tasks only; `upcomingCount` ignores projected rows; `WidgetStore.complete` refuses one. `UpcomingListFactory` draws a projected row without its circle (the room kept, as a row without completion), and `TodayWidget.dayHeading` writes the existing "Today" string for today. No new string, layout or colour.

## Data model impact

None: no op, no field. The bridge contract gains one optional field.

## Interface budget

The widget is not a web screen. It shows no new chrome: one more day heading at most, and the rows the page shows.

## Risks

- More rows with projections on: the publication stays capped at 50 rows; the tasks not published are still counted in "+ n more".
- Dependency size and memory: none added. `listGroups` and the projection code are already part of the app; the projections are computed only while the switch is on.
