# A failing calendar account shows where the calendar is used

## Why

GitHub issue #3044: a Fastmail account's checks failed for about an hour (`Failed · http_405`) and nothing in the app said so. The person found out only when a calendar change did not show up, and went looking in Settings. Meanwhile the events next to their tasks in Day and Week were stale, with no sign of it.

## What Changes

- While a calendar sync account is **Failed**, **Reconnect** or **Stopped**, the status line of Day, Week, Month, the stacked months and Today's agenda reads "Fastmail hasn’t synced since 17:02". It shows the time for today, the date and time for an earlier day, and "Fastmail hasn’t synced" when it never synced. It takes the slot of the "Calendars as of …" line, in the warning tone, and opens Settings → Integrations → Calendars on its Sync part.
- The events route's entries for connected calendars carry `syncState` (`failed`, `reconnect` or `stopped`, absent while the account syncs), `connectionName` and `syncedAt`. The device keeps them with the rest of the cached calendars, so the line also shows offline.
- A link to the calendar sync card (this line, the settings search) opens the Calendars page on its Sync part.

No new op field, route or environment variable. The response change is additive.

## Out of scope

- A notification after an account has failed for a while. The line is where the person looks at the calendar. A push can follow if this is not enough.
- Upcoming's agenda, which shows events only on request and has no header status line.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `calendar-sync`: the calendar views name an account that needs attention.
