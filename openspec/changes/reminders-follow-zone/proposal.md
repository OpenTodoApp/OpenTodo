# Proposal

## Why

Issue #3706: after a flight from Beijing to New York, reminders fire at the wrong time. The first case (an iPhone notification for a fixed moment shifting with the zone) was fixed in 1.32.0. This change is the second: a task due tomorrow at 09:00 is *floating* (the same wall-clock time wherever you are), and the app shows it at 09:00 in New York, but its relative reminder still holds the instant computed in Beijing, so it rings at 20:00 the evening before. The same holds for date-only dues and deadline reminders (09:00 on the day). The firing time is written once, by the device that set the date, and nothing moves it when that device changes zone; the server's push, the Android alarms and the in-app watcher all fire at that stored instant.

## What Changes

- **A device that changes zone moves its floating reminders.** Each device remembers the zone it last computed reminders in. When it runs in another zone (after a completed pull, and at once when the app sees the zone change), it moves every pending relative or deadline reminder that counts from a floating date to the same wall time in the new zone, with ordinary reminder ops. Only a reminder still holding the time computed in the old zone moves, so one snoozed, or moved by another device, keeps its time. Reminders of a zoned due (a fixed instant) and absolute reminders never move. A device's first run only records its zone, so a computer left at home does not move the reminders back.
- **The notifications and widgets are handed over again** when the zone changes, so their written times are in the new zone.
- **Android starts a refresh on a zone change** (`TIMEZONE_CHANGED`), so the reminders move before they ring even when the app is not opened.

Not **BREAKING**. No new op field, route, setting or environment variable: the moves are `fire_at` writes, which already sync and converge by last-writer-wins. The remembered zone is a local `meta` row.

## Out of scope

- Reporting the IANA zone to the server instead of a fixed offset (#3706 point 4): REST writes that recompute reminders keep using the last reported offset.
- The iPhone moving reminders while the app is not opened: iOS gives no way to wake the app on a zone change; it moves them the next time the app or its background refresh runs.
- A per-person "home zone" setting.

ROADMAP item advanced: none (bug fix on `reminders`).

## Capabilities

### Modified Capabilities

- `reminders`: "Floating reminders follow the device's time zone" (ADDED).

## Impact

- **Web:** `web/src/lib/reminders.ts` (`followZoneChange`, `followDeviceZone`), `reminderTime.ts` and `reminderSource.ts` (an optional zone for floating dates), `sync.ts` (after a completed pull), `app/Shell.tsx` (on zone change), `shellPublish.ts` (republish on zone change).
- **Android:** `BootReceiver` and the manifest listen for `TIMEZONE_CHANGED`. No permission.
- **Docs:** `docs/reminders.md`.
- **Server, iOS, data model:** none.
