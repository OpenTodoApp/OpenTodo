# Proposal

## Why

People want their whole day in one place, but the calendars they need most are often the ones OpenTodo cannot reach. A work Google or Microsoft account commonly blocks OAuth apps it has not approved, and limits secret iCal addresses to free/busy, so neither calendar sync (`calendar-sync`) nor a subscription (`calendar-feeds`) can show those meetings. The one client such accounts reliably allow is the phone's own calendar. On iOS, EventKit gives an app every calendar the Calendar app shows (iCloud, Google, Exchange, subscribed and local), once the person allows it. Other task apps let people "include calendars from this device" for exactly this reason.

The iPhone app (`ios-shell`) can already run the web app in the background and hand data across the bridge. So it can read the calendars the person picks and upload their occurrences to the server. From there, every device (web, Android, other iPhones) shows them through the existing calendar-feeds path.

## What Changes

- **Calendars from this iPhone.** In the iPhone app, Settings → Calendars offers "Add calendars from this iPhone". iOS asks for Calendar access then, and not before. The person ticks the calendars they want, and each becomes a calendar subscription whose source is that device rather than a URL.
- **The device uploads, the server never fetches.** The web app, running in the shell, reads the ticked calendars' occurrences through the bridge for a fixed window (30 days back, 90 ahead) and replaces that window on the server in one request. The phone sends nothing when nothing changed. It uploads when the app opens or returns to the foreground, when iOS says the calendar store changed, and in the existing background refresh.
- **Busy only.** Each device calendar can be uploaded as busy only: start, end, all-day and free/busy, with no title, location or notes. The server never receives the details, and every device shows "Busy". Busy only is on by default for an encrypted account.
- **Shown everywhere, as any subscribed calendar.** Device calendars' events are served by `GET /api/v1/calendar-feeds/events` like a subscription's, read-only and without `rev` or `access`. So Day, Week, Plan, Month, Year, capacity and the assistant's free time use them on every device with no change.
- **Staleness is visible.** Each device calendar shows its device and the time of its last upload in Settings. In the calendar views, the existing "Calendars as of <time>" note also appears, naming the device, when a shown device calendar has not uploaded for 12 hours.
- **Bridge contract.** A new `calendars` family: the `device-calendars` capability, a `readDeviceCalendars` method, and `device-calendars` and `device-calendars-changed` shell events. The contract version goes up by one. This is additive.

No op field, no new environment variable, no change to the op log. Not **BREAKING**.

## Out of scope

- **Writing to device calendars.** Device events are read-only in OpenTodo, as subscribed events are. Moving or renaming them through EventKit can be a later change.
- **Android.** The bridge family is platform-neutral, so an Android reader (`CalendarContract`) is a small follow-up. It is not built here.
- **Mac.** The iPhone app on an Apple Silicon Mac would work the same way if the App Store build allows it. Turning that on is a distribution decision for `ios-distribution`, not this change. The `desktop-shell` (Next) may read macOS calendars later through the same contract.
- **The browser.** A web page cannot read the operating system's calendars. The web app shows device calendars uploaded from a phone, and offers the "Add" action only inside a shell with the capability.
- **Merging the same calendar across devices.** Each device's calendar is its own subscription. Two iPhones that both upload "Work" show it twice until the person removes one.
- **Reminders (EventKit `EKReminder`).** Importing Apple Reminders is `importer`'s job, not this one.

## Roadmap

Listed under Next as `device-calendars`. It extends "Calendar feeds" (0.17) to calendars only a device can read, and builds on the iPhone app (`ios-shell`) and its background run (`shell-reminders-on`).

## Capabilities

### New Capabilities

- `device-calendars`: calendar subscriptions whose events a device uploads: choosing the calendars, the upload route and its window, limits and idempotence, busy only, staleness, removal, and what happens when access is revoked or a calendar disappears from the device.

### Modified Capabilities

- `calendar-feeds`: "Subscription fields": a subscription has either a URL or a device source, and only URL subscriptions are fetched.
- `native-shells`: new requirement "Device calendars for the web app": the iOS shell's `device-calendars` capability, when it asks for Calendar access, what it hands the page and when it says the store changed.

## Impact

- **Data model:** one new side table, `calendar_device_sources`, marks a calendar subscription as a device's: the device's calendar store id and name, the device's calendar id, `busy_only` and the hash of the last upload. Occurrences use the existing `calendar_events` table. The design has the schema, what the server stores and how a device calendar syncs. Subscriptions stay server data: no op, not synced, not exported.
- **API:** `POST /api/v1/calendar-feeds/subscriptions` accepts a device source. New `PUT /api/v1/calendar-feeds/subscriptions/{id}/occurrences`. Subscriptions report `source`, `deviceName` and `busyOnly`.
- **Code:** `internal/calfeed` (store, worker skips device subscriptions), `internal/httpapi/calfeed.go`, a migration, `web/src/lib` (bridge reader, upload, staleness), the Calendars settings screen, `mobile/contract/schema/calendars.json` and its generated types, and the iOS shell (`DeviceCalendars.swift`, `Info.plist` usage string, `BackgroundRefresh`).
- **Privacy:** event content leaves the phone only for calendars the person ticks, and only to their own server. Busy only lets them share their time without the details. `PrivacyInfo.xcprivacy` stays as it is: Apple's "collected" means sent to the developer or a third party, and the events go only to the person's own server.
- **Binary and bundle size:** no new dependency. EventKit is a system framework. The settings screen code loads lazily, as the rest of Calendars settings does.
