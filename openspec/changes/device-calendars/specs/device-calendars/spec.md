# Spec Delta

## ADDED Requirements

### Requirement: Same owner switch as calendar feeds
Device calendars SHALL be available exactly when calendar feeds are enabled (`calendar_feeds.enabled`). While calendar feeds are disabled, the device routes SHALL answer 404 like every other `/api/v1/calendar-feeds` route, the app SHALL not offer to add device calendars, no device SHALL upload, and no device calendar's events SHALL be served.

#### Scenario: Feature off
- **WHEN** the owner has not enabled calendar feeds and a user opens Settings → Calendars in the iPhone app
- **THEN** no "Add calendars from this iPhone" action is shown and `PUT /api/v1/calendar-feeds/subscriptions/{id}/occurrences` answers 404

### Requirement: Adding calendars from a device
Inside an app whose shell lists `device-calendars`, Settings → Calendars SHALL offer "Add calendars from this iPhone" (or "this device" on other platforms). The action SHALL open a dialog that lists the device's readable calendars grouped by account, each with its colour, a checkbox and a "Busy only" switch, with calendars this device already uploads ticked. Saving SHALL create a device subscription for each newly ticked calendar through `POST /api/v1/calendar-feeds/subscriptions` with `{"device": {"id", "name", "calendarId"}, "name", "color", "busyOnly"}`, enable or disable existing ones to match the ticks, and upload at once. Each device calendar SHALL count toward the limit of 10 subscriptions. Adding a calendar this device already has SHALL return the existing subscription. The dialog, like the rest of the panel, SHALL need a connection and SHALL be disabled while offline. Every action SHALL be reachable with the keyboard.

#### Scenario: Add a work calendar
- **WHEN** the person ticks "Work" (Exchange) and "Family" (iCloud) and saves
- **THEN** two subscriptions named "Work" and "Family" with the calendars' colours are listed as "From iPhone", and their events appear in the Week within a minute on every device

#### Scenario: Limit
- **WHEN** a user with 9 subscriptions ticks two calendars
- **THEN** the first is added, the second is refused with a message that 10 calendars is the limit, and the dialog keeps it unticked

#### Scenario: Not offered in a browser
- **WHEN** a user opens Settings → Calendars in a desktop browser
- **THEN** device calendars uploaded from their iPhone are listed with their device, and no add action is offered

#### Scenario: Create requires authentication
- **WHEN** a device subscription is posted without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Malformed device source
- **WHEN** a device source is posted without a `calendarId`, or with a name over 100 characters
- **THEN** the response is a 400 `invalid_input` error naming the field and nothing is stored

#### Scenario: Offline
- **WHEN** the device is offline and the person opens the dialog
- **THEN** the dialog's actions are disabled and it says a connection is required; nothing is queued

### Requirement: Uploading a device calendar's occurrences
A device SHALL upload a device subscription's occurrences with `PUT /api/v1/calendar-feeds/subscriptions/{id}/occurrences`, carrying the window `from` and `to` (dates), a content `hash` and the occurrences, each with an identity (`uid`, `instance`), an optional summary and location, a start and an end as `{date, time?, tz?}`, `allDay` and `free`. The server SHALL replace all of that subscription's stored occurrences with the uploaded ones in one transaction, so the window is the whole of a device calendar and nothing outside it accumulates, set the subscription's last success time, hash and event count, and signal the change to the user's online devices as a fetch does. The route SHALL answer 200 with the subscription and whether anything changed; an upload whose hash equals the stored hash SHALL write nothing. The device SHALL upload a window from 30 days before its current day to 90 days after it. The server SHALL refuse a window wider than 130 days, more than 5,000 occurrences, or a body over 2 MiB. Only the device named by the subscription SHALL upload it: an upload that names another device SHALL be refused. Every uploaded occurrence SHALL overlap the window. Occurrences are server data, never operations: an upload that fails leaves the previous occurrences in place, and the next upload replaces the whole window, so devices converge on the last successful upload without merging.

#### Scenario: Weekly upload replaces the window
- **WHEN** the iPhone uploads "Work" after a meeting was deleted in the Calendar app
- **THEN** the meeting is gone from the server and, within a minute, from every online device's Week

#### Scenario: Nothing changed
- **WHEN** the device computes the same hash as the subscription's stored hash
- **THEN** it sends no request; and a repeated upload of the same hash answers 200 with `changed: false` and writes nothing

#### Scenario: Upload requires authentication
- **WHEN** the upload route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Read token
- **WHEN** a `read` or `agent` API token uploads occurrences
- **THEN** the response is a 403 `insufficient_scope` error and nothing changes

#### Scenario: Window too wide
- **WHEN** an upload's window spans 200 days
- **THEN** the response is a 400 `invalid_input` error naming `to` and nothing changes

#### Scenario: Too many occurrences
- **WHEN** an upload carries 5,001 occurrences
- **THEN** the response is a 400 `invalid_input` error naming `occurrences` and nothing changes

#### Scenario: Wrong device or source
- **WHEN** a laptop session uploads to the iPhone's subscription, or any session uploads to a URL subscription
- **THEN** the response is a 409 `conflict` error and nothing changes

#### Scenario: Another user's subscription
- **WHEN** a user uploads to a subscription id of a different account
- **THEN** the response is a 404 `not_found` error

#### Scenario: Offline phone
- **WHEN** the iPhone has no connection when the calendar store changes
- **THEN** nothing is uploaded or queued, other devices keep the last uploaded events, and the next trigger after the connection returns uploads the current window

#### Scenario: Truncated
- **WHEN** a calendar holds 6,000 occurrences in the window
- **THEN** the device uploads the earliest 5,000 and the subscription carries the warning `truncated`

### Requirement: When a device uploads
The web app, inside a shell with `device-calendars` and with full Calendar access, SHALL read this device's enabled device subscriptions and upload each one whose content changed: when the app starts or returns to the foreground and the last read was more than 5 minutes earlier; when the shell sends `device-calendars-changed`; and in every background run before the run is said to be done. A failed upload SHALL be retried by the next of these triggers, not queued. The web app SHALL never ask for Calendar access during these reads.

#### Scenario: Background run
- **WHEN** iOS starts a background run while a meeting was added on the laptop's Calendar app and synced to the iPhone
- **THEN** the run uploads the changed calendar before it says it is done, and the meeting shows in the web app

#### Scenario: Server unreachable
- **WHEN** an upload fails because the server cannot be reached
- **THEN** the previous events stay on the server, and the next foreground or background run uploads again

### Requirement: Busy only
A device subscription with busy only on SHALL be uploaded without summary or location, and the server SHALL refuse with 400 `invalid_input` an upload to such a subscription that carries either. Its events SHALL be served without a summary, and every device SHALL draw them as "Busy" in the viewer's language, with the calendar's colour and the free/busy treatment of any event. Turning busy only on SHALL take effect with the next upload, which replaces the stored titles; turning it off SHALL take effect with the next upload too. For an account with end-to-end encryption, busy only SHALL be on by default in the dialog, which SHALL say that titles of calendars without busy only are stored unencrypted on the server.

#### Scenario: Work calendar as busy only
- **WHEN** "Work" is added with busy only and holds "1:1 with Dana" from 14:00 to 14:30
- **THEN** the server stores an occurrence from 14:00 to 14:30 with no summary, and the Week on the laptop shows "Busy" from 14:00 to 14:30

#### Scenario: Titles sent anyway
- **WHEN** an upload to a busy-only subscription carries a summary
- **THEN** the response is a 400 `invalid_input` error naming `summary` and nothing changes

#### Scenario: Encrypted account
- **WHEN** a user of an encrypted account opens the dialog
- **THEN** every calendar's busy only switch starts on and the dialog says titles would otherwise be stored unencrypted

### Requirement: Device events are shown like subscribed events
Events of device subscriptions SHALL be served by `GET /api/v1/calendar-feeds/events` as events of URL subscriptions are, without `rev` or `access`, with the subscription carrying `source: "device"`, `deviceName` and `busyOnly`. Every device SHALL cache, draw, hide and count them toward capacity and free time exactly as subscribed events, read-only. Offline, a device SHALL show them from its cache as for any subscription.

#### Scenario: Seen on the laptop
- **WHEN** the iPhone uploaded "Work" and the person opens Day on the laptop
- **THEN** the meetings are drawn as read-only events with the calendar's dot, and moving one is not offered

#### Scenario: Counted toward capacity
- **WHEN** a busy device event covers 2 hours of a day with capacity on
- **THEN** the day's available time is 2 hours less, as with a subscribed event

### Requirement: Stale device calendars are visible
Settings SHALL show each device subscription's device name and the time of its last successful upload. The calendar views SHALL show the existing "Calendars as of <time>" note, naming the device, when an enabled device subscription with events in view has not uploaded for 12 hours, using the oldest such upload. No other control SHALL be added to the calendar views.

#### Scenario: Phone left at home
- **WHEN** the iPhone last uploaded "Work" 14 hours ago and the person opens the Week on the laptop
- **THEN** the toolbar shows "Calendars as of" that time with "iPhone", and the events are drawn as last uploaded

#### Scenario: Fresh upload
- **WHEN** every shown device calendar uploaded within the last 12 hours and the device is online
- **THEN** no staleness note is shown

### Requirement: Access lost or calendar gone
When the device's read reports anything but full Calendar access, the web app SHALL mark this device's device subscriptions stopped with the reason `device_access`. When a ticked calendar is no longer on the device, it SHALL mark that subscription stopped with `device_calendar_gone`. A stopped device subscription SHALL keep its last events, served as before. Settings SHALL show the reason on its row, with "Open iPhone Settings" for access on that device and delete everywhere. A later read that finds access and the calendar again SHALL clear the reason and upload.

#### Scenario: Access turned off
- **WHEN** the person turns off OpenTodo's Calendar access in iPhone Settings and opens the app
- **THEN** the device rows say the iPhone no longer allows reading calendars, and the events stay as last uploaded

#### Scenario: Calendar removed from the phone
- **WHEN** the person removes their work account from the iPhone
- **THEN** the "Work" row says the calendar is no longer on the iPhone, and deleting the row removes its events from every device after their next refresh

### Requirement: Removing and disabling device calendars
Deleting or disabling a device subscription SHALL behave as for any subscription, from any device: deleting removes its events from the server and from every device after their next refresh; disabling stops serving its events, and the uploading device SHALL skip it until it is enabled again. Unticking a calendar in the dialog SHALL disable its subscription. Signing out on the uploading device SHALL not delete its device subscriptions.

#### Scenario: Delete from the laptop
- **WHEN** the person deletes the iPhone's "Family" calendar in Settings on the laptop and confirms
- **THEN** its events disappear from every device after their next refresh, and the iPhone uploads it no more

#### Scenario: Untick on the phone
- **WHEN** the person unticks "Family" in the dialog and saves
- **THEN** the subscription is disabled, its events are no longer served, and ticking it again resumes uploads
