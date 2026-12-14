# Proposal

## Why

The Android Upcoming widget lists the app's Upcoming as it is out of the box, whatever the person chose for Upcoming in the app (GitHub issue 2662): with Start with Today on, the app's Upcoming leads with Today's tasks and the widget does not; with Show repeating occurrences on, the app lists the next dates of repeating tasks and the widget does not; the order chosen in Display options and the account's choice to list tasks assigned to others are ignored too. The widget and the page it opens should show the same list.

## What Changes

- **The web app publishes Upcoming as its options lay it out.** `shellUpcoming` reads the same options the Upcoming page reads: Start with Today (Today's tasks first, under today, Earlier first and Blocked last, in Today's order), the order of each day from Upcoming's Display options (Manual order being the day order Today and Upcoming share, by part of the day while day parts are on), tasks assigned to others when the account lists them, and this device's Show repeating occurrences (the projected dates of the next 14 days, after each day's tasks). The order comes from the list code the page uses (`upcomingDayOrder`, `dayOrder`), not a copy.
- **Projected dates are marked.** An Upcoming row gains an optional `projected: true` in the bridge contract. Such a row is outside `count`, has no completion circle, and a tap opens the repeating task. Its `due` is its own date, so a released shell that ignores the field and ticks it completes nothing (the web app completes a tick only while the task is due on that day).
- **The Android widget draws them.** A heading "Today" for today's tasks, no circle on a projected date, and "+ n more" counts tasks only.
- The publication follows a change of these options at once: the account's are synced preferences the publisher already watches, and Show repeating occurrences, kept on the device, now wakes it too.

Out of scope: Upcoming's query and duration filters (a narrowing of the page for the moment, shown as a chip, not a setting of the list), Nest subtasks, Later days and the row properties chosen in Show on rows (the widget's rows are the compact row of widget-rows-like-app), calendar events, and the iPhone app (it has no Upcoming widget). No ROADMAP.md item; it fixes a reported gap of the Android widgets.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: the Upcoming widget follows Upcoming's options.

## Impact

- `web/src/lib/shellPublish.ts` (`shellUpcoming`, `upcomingOptions`), `web/src/lib/listGroups.ts` (`dayOrder`, `upcomingDayOrder` exported), `web/src/lib/projectionSwitches.ts` (the device switches, moved out of `app/calendar/projectionSwitches.tsx` so the publisher reads them without UI code).
- `mobile/contract/schema/widgets.json` (`ShellWidgetUpcomingRow.projected`, additive) and the generated TypeScript, Kotlin and Swift; the fixture `widget-upcoming-options.json`.
- `mobile/android/app/src/main/java/app/opentodo/WidgetModel.kt`, `Widgets.kt`; existing strings only.
- No server or op change, no new dependency.
