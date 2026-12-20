# Design: calsync-health-in-views

## D1. The health rides on the calendars the views already hold

The calendar views read connected calendars from the events route's `subscriptions`, kept in Dexie. Each connected calendar's entry already names its connection (`connectionId`). It now also carries the connection's `syncState`, but only for `failed`, `reconnect` and `stopped`, plus its `connectionName` and `syncedAt` (last success). This needs no new request, route or store, and it works offline from the cache. Every connection shows at least its target calendar, so every account has an entry.

## D2. One line, in the existing slot

`CalendarStatus`, the header status line of Day, Week, Month, the stacked months and Today's agenda, shows the first troubled account ahead of the freshness line. Placement mode still comes first. The line is a link in the warning tone, not a banner: it adds no row of chrome and no new control. The time is the wall clock for today, as in "Calendars as of …", and the date and time for an earlier day.

## D3. The link opens the Sync part

The link loads `settingsIndex` on click, asks for focus on `calendar-sync-heading` and navigates to Settings → Integrations → Calendars. `CalendarsSettings` opens its Sync part when the pending focus names the calendar sync card, as it already does for a sign-in result in the query. The settings search's calendar sync entry gets the same behaviour.

Data model: none (a response field, additive). Bundle: a few lines in the calendar views' chunk, and `settingsIndex` stays lazy. Interface budget: no new row, scroll region, property or shortcut.
