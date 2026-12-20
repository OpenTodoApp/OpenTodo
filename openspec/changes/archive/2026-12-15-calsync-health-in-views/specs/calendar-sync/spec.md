## ADDED Requirements

### Requirement: A failing account shows in the calendar views
While a calendar sync connection is in the state `failed`, `reconnect` or `stopped`, the status line of Day, Week, Month, the stacked months and Today's agenda SHALL name it: "{name} hasn’t synced since {when}". `{when}` SHALL be the time of its last successful sync when that was today, and the date and time otherwise. A connection that never synced SHALL read "{name} hasn’t synced". The line SHALL open Settings → Integrations → Calendars on its calendar sync part. Placement mode SHALL take precedence over it, and it SHALL take precedence over the line about how fresh the cached calendars are. The events route SHALL give each connected calendar's entry the connection's `syncState` (absent while the connection is in any other state), `connectionName` and `syncedAt`. The device SHALL keep these with the cached calendars, so offline it SHALL show the state of the last refresh. The line SHALL disappear at the first refresh after the connection syncs again.

#### Scenario: A failing account in Day
- **WHEN** the user's Fastmail connection last synced today at 17:02 and its checks now fail
- **THEN** Day and Week read "Fastmail hasn’t synced since 17:02", and activating it opens the calendar sync settings

#### Scenario: Back in sync
- **WHEN** the connection syncs again and the calendars are refreshed
- **THEN** the line is gone

#### Scenario: Another person's connection
- **WHEN** another user's connection fails
- **THEN** the user's calendar views do not mention it, since the events route serves only the user's own connections
