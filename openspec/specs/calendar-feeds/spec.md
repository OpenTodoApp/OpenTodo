# calendar-feeds Specification

## Purpose
Lets a user see their other calendars inside OpenTodo's Day and Week grids by subscribing to iCalendar URLs the server fetches on a schedule, and lets calendar apps subscribe to the user's tasks through a private read-only iCalendar feed URL, under one owner switch and the outbound policy shared with webhooks.

## Requirements

### Requirement: Off by default, enabled by the owner
Calendar feeds SHALL be disabled until the owner enables them in Settings or through the optional `OPENTODO_CALENDAR_FEEDS=true` preset, which applies on first start only. While disabled, every `/api/v1/calendar-feeds` route and every `/feeds/` path SHALL answer 404, and the server SHALL fetch no subscription. Enabling or disabling SHALL take effect without a restart and SHALL be recorded as a server setting. Every signed-in user SHALL read the state; only the owner SHALL change it.

#### Scenario: Default
- **WHEN** a server starts without `OPENTODO_CALENDAR_FEEDS` and the owner has never touched the setting
- **THEN** `GET /api/v1/settings/calendar-feeds` reports `enabled: false`, `/feeds/anything/tasks.ics` answers 404 and no outbound request is made

#### Scenario: Owner enables it
- **WHEN** the owner sends `PUT /api/v1/settings/calendar-feeds` with `{"enabled": true}`
- **THEN** the routes work on the next request, existing subscriptions are fetched within a minute, and the audit log holds a `settings.changed` event for `calendar_feeds.enabled`

#### Scenario: Member cannot change it
- **WHEN** a member calls `PUT /api/v1/settings/calendar-feeds`
- **THEN** the response is a 403 `forbidden` error and the setting is unchanged

#### Scenario: Preset applies once
- **WHEN** the server first starts with `OPENTODO_CALENDAR_FEEDS=true`, the owner later disables the feature, and the server restarts with the variable still set
- **THEN** the feature stays disabled

### Requirement: Subscription management
A signed-in user SHALL create, list, update, enable or disable and delete their own calendar subscriptions through Settings and `GET`/`POST /api/v1/calendar-feeds/subscriptions`, `PATCH`/`DELETE /api/v1/calendar-feeds/subscriptions/{id}`. A user SHALL have at most 10 subscriptions. They SHALL see another account's only while it is shared with a workspace of theirs, and SHALL never touch it. Subscriptions are server data: never operations, never synced, never exported, so managing them needs a connection.

#### Scenario: Create a subscription
- **WHEN** a user POSTs `{"url": "webcal://calendar.example.com/team.ics", "name": "Team"}`
- **THEN** the response is 201 with the subscription, its first fetch has been attempted and its result is reported in the subscription's status

#### Scenario: Routes require authentication
- **WHEN** any `/api/v1/calendar-feeds` route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Eleventh subscription
- **WHEN** a user with 10 subscriptions posts another
- **THEN** the response is a 409 `limit_reached` error and nothing is stored

#### Scenario: Another user's subscription
- **WHEN** a user requests a subscription id that belongs to a different account
- **THEN** the response is a 404 `not_found` error

#### Scenario: Delete removes its events
- **WHEN** a user deletes a subscription
- **THEN** the response is 204 and its cached events are gone from the server and from every device after their next refresh

#### Scenario: Read token
- **WHEN** a `read` or `agent` API token creates, changes or deletes a subscription
- **THEN** the response is a 403 `insufficient_scope` error and nothing changes

### Requirement: Subscription fields
A subscription SHALL have a URL with scheme `http`, `https` or `webcal` (read as `https`), at most 2,048 characters; a name of at most 100 characters, defaulting to the calendar's own name when it has one; a colour from the app's palette; and an enabled flag, on by default. A disabled subscription SHALL not be fetched and its events SHALL not be served.

#### Scenario: Invalid URL
- **WHEN** a user submits a `ftp://` URL or an empty one
- **THEN** the response is a 400 `invalid_input` error naming `url` and nothing is stored

#### Scenario: Name from the calendar
- **WHEN** a user adds a URL without a name and the calendar declares the name "Family"
- **THEN** the subscription is named "Family" after its first fetch

#### Scenario: Disable
- **WHEN** a user disables a subscription
- **THEN** its events disappear from the grid after the next refresh and no fetch of it happens until it is enabled again

### Requirement: Outbound fetch policy
Subscription fetches SHALL follow the private network protection of webhooks: addresses that are loopback, link-local, unique-local or private, multicast, unspecified or a cloud metadata address SHALL be refused at creation, at every URL change and at every fetch after resolving the host, unless the owner allowed private network targets; the connection SHALL go to the checked address, ignoring any proxy from the environment. Up to three redirects SHALL be followed, each hop checked the same way.

#### Scenario: Private target refused
- **WHEN** a user adds `http://192.168.1.20/calendar.ics` and the owner has not allowed private targets
- **THEN** the response is a 400 `private_target` error explaining the owner setting and nothing is stored

#### Scenario: Owner allows the local network
- **WHEN** the owner has allowed private network targets and the same URL is added
- **THEN** it is accepted and fetched

#### Scenario: Redirect to a private address
- **WHEN** a public host answers a subscription fetch with a redirect to `http://169.254.169.254/`
- **THEN** the redirect is not followed, the fetch fails with reason `private_target` and no connection to that address is made

#### Scenario: Too many redirects
- **WHEN** a host redirects four times in a row
- **THEN** the fetch fails with reason `too_many_redirects` and the subscription's status shows it

### Requirement: Scheduled fetching
The server SHALL fetch every enabled subscription at least every 15 minutes while the feature is on, in one server process at a time, using conditional requests when the source supports them, with a 20-second timeout and a 32 MB download limit. It SHALL read a calendar as it arrives, one event at a time, and keep only the events that can add, move or remove an occurrence in the occurrence window: an event whose time or additional date overlaps it, a recurring event whose rule has no end or ends no earlier than the window, an override whose new time or replaced instance is in the window, and every override of this and following occurrences. One event SHALL hold at most 1 MB and 5,000 content lines (a larger one makes the calendar `invalid_calendar`), the calendar's own properties at most 1 MB and 5,000 content lines in all, however many events are between them (more makes the fetch fail with `too_large`), and the events kept from one calendar at most 4 MB; past that the rest SHALL be left out with a status warning. At most two calendars SHALL be fetched at once, the fetches of Create, a URL change and Refresh now included; such a request waits for its turn. A fetch SHALL never make the previously stored events disappear unless it succeeds with new content.

#### Scenario: Unchanged source
- **WHEN** a source answers a conditional request with 304
- **THEN** the stored events are kept, no body is downloaded and the subscription's last-checked time advances

#### Scenario: Body too large
- **WHEN** a source sends more than 32 MB
- **THEN** the fetch is abandoned, the previous events are kept, the status reads `too_large` and the Calendar feeds screen says the calendar is larger than 32 MB and suggests calendar sync

#### Scenario: A calendar's whole history
- **WHEN** a source sends 10 MB: ten years of single events, a weekly event started years ago with one occurrence moved, and a few events in the window
- **THEN** the fetch succeeds, the stored occurrences are the windowed events and the weekly event's occurrences in the window with the moved one at its new time, no older event is stored, and the server's memory does not grow with the download

#### Scenario: Many calendar properties
- **WHEN** a source sends 30 MB made of the calendar's own properties with empty time zones between them
- **THEN** the fetch fails with `too_large` after about 5,000 properties, the previous events are kept, and the server's memory does not grow with the download

#### Scenario: Not a calendar
- **WHEN** a source answers 200 with an HTML page
- **THEN** the fetch fails with reason `invalid_calendar`, the previous events are kept and the status says the URL did not return a calendar

#### Scenario: Legacy Entourage metadata
- **WHEN** an otherwise readable calendar contains the legacy `X-ENTOURAGE_UUID` property
- **THEN** the fetch succeeds and its events are kept without interpreting that property, while other malformed property names and parameters remain invalid

#### Scenario: Refresh now
- **WHEN** a user calls `POST /api/v1/calendar-feeds/subscriptions/{id}/refresh`
- **THEN** the fetch runs at once and the response carries the new status; from the thirteenth hand-triggered fetch of the user within an hour on, the response is 429 `rate_limited`

### Requirement: Fetch backoff
After a failed fetch the subscription's interval SHALL double, up to 6 hours, and return to normal after a success. A calendar that declares a longer refresh interval SHALL be honoured up to 24 hours. A fetch refused by the outbound policy SHALL stop the schedule until the user edits or re-enables the subscription.

#### Scenario: Source down
- **WHEN** a source times out on three fetches in a row
- **THEN** the stored events from the last successful fetch stay visible, the status shows the error and the time of the last success, and the next attempt waits longer each time

#### Scenario: Calendar asks for hourly refresh
- **WHEN** a calendar declares a refresh interval of one hour
- **THEN** it is fetched about hourly instead of every 15 minutes

#### Scenario: Host turns private
- **WHEN** a subscription's host starts resolving to a private address and private targets are not allowed
- **THEN** the fetch fails with `private_target`, the subscription is marked as stopped, and no further fetch happens until the user edits or re-enables it

### Requirement: Occurrence window and expansion
From each fetched calendar the server SHALL keep the `VEVENT` occurrences that overlap the window from 30 days before to 365 days after the fetch day, expanding recurrence rules, additional dates, exceptions and overridden instances, and SHALL keep at most 5,000 occurrences per subscription, earliest first. A rule beyond the supported grammar SHALL yield its first occurrence only and be counted in the subscription's warnings.

#### Scenario: Weekly meeting with an exception
- **WHEN** a feed holds a Monday 10:00 to 11:00 event repeating weekly with one `EXDATE` and one moved occurrence (`RECURRENCE-ID`)
- **THEN** the stored occurrences skip the excluded Monday, show the moved one at its new time and keep every other Monday in the window

#### Scenario: Supported rule parts
- **WHEN** a rule uses `FREQ` daily, weekly, monthly or yearly with `INTERVAL`, `COUNT`, `UNTIL`, `BYDAY` with ordinals, `BYMONTHDAY`, `BYMONTH`, `BYSETPOS` or `WKST`
- **THEN** every occurrence in the window is produced

#### Scenario: Unsupported rule
- **WHEN** an event's rule uses `BYHOUR`
- **THEN** only its first occurrence is kept and the subscription's status counts one unsupported rule

#### Scenario: Occurrence cap
- **WHEN** a calendar expands to more than 5,000 occurrences in the window
- **THEN** the earliest 5,000 are kept and the status says the calendar was truncated

### Requirement: Occurrence content
Each stored occurrence SHALL carry the summary, location, start and end, whether it is all-day, whether it is busy or free, and its subscription. Times SHALL keep the zone they were given, with Windows zone names resolved to IANA zones; a zone that cannot be resolved SHALL make the times floating and be counted in the warnings. Cancelled events SHALL be dropped.

#### Scenario: Time zones
- **WHEN** an event starts at `09:00` with `TZID=W. Europe Standard Time` and another at `08:00Z`
- **THEN** both are stored with the zone they were given, the Windows name resolved to `Europe/Berlin`, and a device in Berlin shows the first at 09:00 and the second at 10:00 during summer time

#### Scenario: Unknown zone
- **WHEN** an event's `TZID` is neither an IANA nor a known Windows name
- **THEN** its times are stored as floating wall-clock times and the subscription's status counts one zone warning

#### Scenario: Cancelled event
- **WHEN** an event carries `STATUS:CANCELLED`
- **THEN** it is not stored and disappears from devices after their next refresh

### Requirement: Events served to devices
`GET /api/v1/calendar-feeds/events?from=YYYY-MM-DD&to=YYYY-MM-DD` SHALL return the occurrences of the caller's subscriptions, and of those shared with a workspace the caller is in, that overlap the range, at most 92 days wide, with start and end as `{date, time?, tz?}` values like a due, the subscription id and when the subscription was last refreshed. For an event of a connected calendar it SHALL also return `rev`, an opaque string that changes whenever the event's remote version does, and `access`, `{update, delete, reason?}`, which says whether OpenTodo may change or delete the event and, when it may not, why, and `changedBy` with the token name when an assistant changed it and the change can still be undone; the subscription of such an event SHALL carry `connectionId`, `calendarUrl`, `caps` and `editEvents`. Events of subscribed (ICS) calendars SHALL carry neither `rev` nor `access`. The route SHALL answer 400 `invalid_input` for a malformed or wider range.

#### Scenario: Week of events
- **WHEN** a device requests `from=2026-10-12&to=2026-10-18`
- **THEN** the response lists every occurrence of the user's enabled subscriptions that overlaps those days, including all-day and multi-day ones, and nothing from disabled subscriptions or from other users' that are not shared with a workspace of theirs

#### Scenario: Range too wide
- **WHEN** a device requests a range of 100 days
- **THEN** the response is a 400 `invalid_input` error naming `to`

#### Scenario: Unauthenticated
- **WHEN** the events route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Editable event of a connected calendar
- **WHEN** a connection with "Edit events in OpenTodo" on shows a writable calendar holding a single event without guests
- **THEN** the event is served with a `rev` and `access: {"update": true, "delete": true}`

#### Scenario: Locked event says why
- **WHEN** the same calendar holds a weekly event
- **THEN** that event is served with `access: {"update": false, "delete": false, "reason": "recurring"}`

#### Scenario: Subscribed calendar event
- **WHEN** the response holds an event of an ICS subscription
- **THEN** it has no `rev` and no `access`

### Requirement: Devices cache events for offline display
A device SHALL keep the occurrences and subscriptions it last fetched in local storage and render the calendar views from that cache, so Day, Week, Plan, Month and Year open offline with the events as of the last refresh. The device SHALL refresh the cache when a calendar view opens and the cache is older than 10 minutes or does not cover the view's days, when the server signals a change over the live channel, and when the connection returns; it SHALL fetch other date ranges on demand while online. A range of up to 92 days SHALL be fetched padded by up to 28 days on each side within 92 days; a wider range (several months, a year) SHALL be fetched as asked, at most 373 days, as consecutive requests of at most 92 days whose occurrences and subscriptions are merged by id and replace the cache together. A failed request SHALL keep the previous cache. The cache is per device and never synced.

#### Scenario: Open the week offline
- **WHEN** the device is offline and the user opens the Week view
- **THEN** the events fetched last time are drawn and the toolbar shows "Calendars as of <time>"

#### Scenario: Server refreshed a subscription
- **WHEN** a scheduled fetch changes a subscription's events while a device shows the Day view online
- **THEN** the device receives the change within a minute without reloading

#### Scenario: Beyond the cache offline
- **WHEN** the device is offline and the user navigates to a week outside the cached range
- **THEN** no events are drawn for it and the toolbar says calendars are unavailable offline for those days

#### Scenario: Sign-out clears the cache
- **WHEN** the user signs out on a device
- **THEN** its cached events and subscriptions are deleted with the rest of the local data

#### Scenario: A year in pieces
- **WHEN** the Year of 2026 opens with no cache
- **THEN** the device requests 1 January to 2 April, 3 April to 3 July, 4 July to 3 October and 4 October to 31 December, stores each event once, and the cache covers the year

### Requirement: Events drawn in Day and Week
The Day and Week views SHALL draw each timed occurrence as a block between its start and end in the viewer's zone, and each all-day or multi-day occurrence as a chip in an all-day strip above the day's unscheduled lane, on each day it covers. An event block SHALL be told apart from a task block by its shape and texture, never by colour alone: it SHALL use the sunken surface as its fill, a hatched 3 px edge on its leading side, the muted text tone for its summary, and its calendar's colour only as a small dot before the summary, while task blocks use a solid edge and a hue fill. A block SHALL show the summary and, on hover or focus, the time, location and calendar name. A free (transparent) occurrence SHALL be drawn as a dashed outline only. The all-day strip SHALL show at most three chips per day; a day with more SHALL show the first three and a "+N" control that expands that day's strip on this device, remembered per device and never synced.

#### Scenario: Meeting next to a task
- **WHEN** a "Team sync" event runs 10:00 to 11:00 and a task block sits at 10:30
- **THEN** both are drawn side by side with the overlap marker, the event on the sunken fill with a hatched edge and its calendar's dot, the task with its project's hue fill and solid edge

#### Scenario: Told apart without colour
- **WHEN** a task of a green project and an event of a green calendar sit side by side
- **THEN** a viewer who cannot see the colour still tells them apart by the hatched edge and the dot of the event against the solid edge and fill of the task

#### Scenario: All-day event
- **WHEN** a subscription holds a two-day all-day "Offsite" event
- **THEN** an "Offsite" chip appears in the all-day strip of both days and nothing is added to the grid or the planned total

#### Scenario: Crowded all-day strip
- **WHEN** a day holds five all-day events
- **THEN** its strip shows three chips and "+2", activating it shows all five on this device until collapsed, and the other days' strips are unchanged

#### Scenario: Free events
- **WHEN** an occurrence is marked transparent (free) in its source
- **THEN** its block is drawn as a dashed outline only, so a free slot still reads as free

#### Scenario: Event across midnight
- **WHEN** an event runs from 22:00 to 02:00 the next day
- **THEN** it is drawn from 22:00 to the end of the first day and from 00:00 to 02:00 on the next

### Requirement: Subscribed and locked events are read-only and can be hidden
Event blocks, chips, rows and marks of subscribed (ICS) calendars SHALL NOT be movable, resizable, completable or drop targets. The same holds for events of connected calendars unless their `access.update` or `access.delete` is true (see `calendar-event-edits`); no event SHALL be completable, and Month and Year rows and marks SHALL stay read-only. Blocks, chips and rows SHALL be reachable with the keyboard for reading. The "Calendars" button of Day, Week, Plan, Month and Year, shown while the user has a calendar, SHALL open a menu whose first item, "Show calendar events", is a per-device switch that hides and shows every calendar's events in all of these views, kept across reloads and never synced. Below 768 px the switch is the page menu's "Calendars" item. The calendar rows that follow it are specified in "Calendars shown per workspace".

#### Scenario: Only the task moves
- **WHEN** the user drags on an event block of a subscribed calendar
- **THEN** nothing is written and the block stays where it is, while a task block next to it can still be dragged

#### Scenario: Connected calendar with edits off
- **WHEN** the user drags an event of a connected calendar whose connection has "Edit events in OpenTodo" off
- **THEN** nothing is written and the event's popover says editing events is off for this connection

#### Scenario: Keyboard
- **WHEN** the user tabs onto an event block and presses Enter
- **THEN** a popover shows the summary, time, location and calendar name, and Escape closes it; for an event that cannot be edited no key moves or edits it

#### Scenario: Hide calendars on this device
- **WHEN** the user opens the toolbar's "Calendars" menu and unchecks "Show calendar events"
- **THEN** event blocks and chips disappear on this device only, the switch's state survives a reload, and other devices are unaffected

#### Scenario: Hidden in the Month and the Year
- **WHEN** the user turns "Show calendar events" off in the Month
- **THEN** the Month's event rows and the Year's event marks disappear on this device, and turning it on in either view shows them again in both

#### Scenario: Month stays read-only
- **WHEN** the user drags an event row in the Month
- **THEN** nothing is written, whatever the event's `access`

### Requirement: Personal task feed URL
A signed-in user SHALL be able to create one private feed URL through Settings and `POST /api/v1/calendar-feeds/feed`, read its status (created, last used) through `GET`, rotate it with another `POST` and revoke it with `DELETE`. Creating or rotating SHALL require a recent sign-in like creating an API token and SHALL be refused for `read` and `agent` tokens.

#### Scenario: Create the feed
- **WHEN** a user creates the feed in Settings
- **THEN** the URL `https://<server>/feeds/<secret>/tasks.ics` is shown once with a copy action and setup notes for Google Calendar, Outlook and Apple Calendar, and later reads return only the creation and last-use times

#### Scenario: Rotate
- **WHEN** a user rotates the feed
- **THEN** a new URL is shown once, the old one answers 404 from then on, and the audit log holds `calendar_feed.rotated`

#### Scenario: Revoke
- **WHEN** a user revokes the feed
- **THEN** the response is 204, the URL answers 404, and `GET` reports no feed

#### Scenario: Stale session
- **WHEN** a session that has not proved its identity within the fresh window creates or rotates the feed
- **THEN** the response is a 403 `reauth_required` error and nothing changes

#### Scenario: Unauthenticated management
- **WHEN** `/api/v1/calendar-feeds/feed` is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Feed secret
The feed secret SHALL carry at least 32 random bytes with a recognisable prefix, SHALL be shown once and stored only as a hash, and SHALL be neither a session, an API token nor an app password: it SHALL be accepted only on the feed route, and no other credential SHALL be accepted there.

#### Scenario: Feed secret refused on the API
- **WHEN** the feed secret is presented as a bearer token to `/api/v1/tasks` or as an app password to `/dav/`
- **THEN** the response is a 401 `unauthorized` error

#### Scenario: Session cookie refused
- **WHEN** a browser with a valid session requests `/feeds/<secret>/tasks.ics` with a wrong secret
- **THEN** the response is 404 regardless of the session

#### Scenario: Database holds no secret
- **WHEN** the server database is inspected
- **THEN** it holds a hash of the feed secret and not the secret itself

### Requirement: Feed content
`GET /feeds/{secret}/tasks.ics` SHALL answer `text/calendar` with one `VEVENT` per open, non-trashed task the user can see (own and shared projects, not archived) whose due date lies from 30 days before to 365 days after the request day. Completed, trashed and undated tasks SHALL NOT appear. The feed SHALL carry a calendar name and an `ETag` for conditional requests.

#### Scenario: Completed or undated tasks
- **WHEN** a task is completed, trashed, in an archived project or has no due date
- **THEN** it does not appear in the feed

#### Scenario: Shared project task
- **WHEN** a task in a project shared with the user is due next week
- **THEN** it appears in the user's feed

#### Scenario: Conditional request
- **WHEN** a calendar app repeats the request with the `ETag` it received and nothing changed
- **THEN** the response is 304 with no body

### Requirement: Feed event mapping
Each feed event SHALL map a date-only due to an all-day event, a timed due to an event starting at that time (floating, or with its zone and a matching time zone definition), lasting the task's estimate or 30 minutes; the title as summary, the description as description, the recurrence as `RRULE`, and a `UID` that stays the same for the task across requests.

#### Scenario: Timed task with an estimate
- **WHEN** a task "Dentist" is due 2026-10-14 at 15:00 with a 45-minute estimate
- **THEN** the feed holds a `VEVENT` from `20261014T150000` to `20261014T154500` with `SUMMARY:Dentist`

#### Scenario: Zoned and recurring
- **WHEN** a task is due 09:30 fixed to `Europe/Berlin` and repeats every Monday
- **THEN** its event carries `DTSTART;TZID=Europe/Berlin`, a matching `VTIMEZONE` and `RRULE:FREQ=WEEKLY;BYDAY=MO`

#### Scenario: Date-only task
- **WHEN** a task is due 2026-10-20 without a time
- **THEN** the feed holds an all-day event on 2026-10-20

### Requirement: Feed access control and limits
An unknown, revoked or deactivated secret SHALL answer 404 without revealing whether it ever existed, and such attempts SHALL be rate limited per client address like failed CalDAV sign-ins. A valid feed SHALL be served at most 60 times an hour and SHALL update its last-use time.

#### Scenario: Unknown secret
- **WHEN** a request names a secret that does not exist
- **THEN** the response is 404, and after 10 such requests from one address within a minute the next answers 429

#### Scenario: Deactivated account
- **WHEN** the owner deactivates an account that has a feed
- **THEN** the feed answers 404 from the next request on, and reactivation restores it

#### Scenario: Polled too often
- **WHEN** a calendar app fetches a feed for the 61st time within an hour
- **THEN** the response is 429 with a `Retry-After` header and the feed is unchanged

### Requirement: Calendar feeds screen
Settings → Integrations SHALL show a Calendar feeds panel with the owner switch (its state for members), the user's subscriptions with their status and actions, and the task feed's state with its actions, every action reachable with the keyboard and destructive ones confirmed in a dialog. Because the data lives on the server, the screen SHALL show the last fetched state while offline and disable actions until the connection returns.

#### Scenario: Subscription row
- **WHEN** a user opens the panel with a subscription whose last three fetches failed
- **THEN** its row shows name, colour, the error, the time of the last successful refresh and the actions edit, refresh, disable and delete

#### Scenario: Feature off for members
- **WHEN** the owner has not enabled calendar feeds and a member opens the panel
- **THEN** it says the owner has not enabled calendar feeds and offers no actions

#### Scenario: Offline
- **WHEN** the panel is opened without a connection
- **THEN** the previously loaded list is visible, actions are disabled and the screen says a connection is required

#### Scenario: Delete confirmed
- **WHEN** a user chooses Delete on a subscription
- **THEN** a dialog says its events will disappear from every device and asks to confirm before anything is deleted

### Requirement: Bounded recurrence expansion
A rule without `COUNT` SHALL be expanded from the window's start, producing the same occurrences in the window as a walk from `DTSTART`. One calendar's expansion SHALL share a budget of 500,000 rule periods and occurrence starts and a 5 second deadline; when either runs out, the occurrences found so far SHALL be kept with a status warning. Devices read the stored occurrences; an offline device keeps its cached events until it syncs.

#### Scenario: Old daily series
- **WHEN** a feed holds a daily event starting on 1 January 1970
- **THEN** every day of the window has its occurrence and the fetch finishes quickly

#### Scenario: Calendar that repeats too much
- **WHEN** a feed's rules would expand to more work than the budget allows
- **THEN** the fetch succeeds with the occurrences found so far and the status warns that some events are left out

### Requirement: Events of connected calendars
Calendars a user connected through calendar sync SHALL be stored as managed subscriptions: their events SHALL be served by `GET /api/v1/calendar-feeds/events` and drawn like subscription events, while the subscription routes, limits and fetcher SHALL never list, count, fetch or change them. The events route SHALL answer while calendar feeds or calendar sync is on; with calendar feeds off it SHALL serve only managed subscriptions. Deleting the connection SHALL delete its managed subscriptions and their events.

#### Scenario: Calendar feeds off, calendar sync on
- **WHEN** calendar feeds are off, calendar sync is on and a user shows a connected calendar
- **THEN** `GET /api/v1/calendar-feeds/events` answers with that calendar's events and `GET /api/v1/calendar-feeds/subscriptions` still answers 404

#### Scenario: Not counted
- **WHEN** a user with 10 subscriptions shows two connected calendars
- **THEN** the subscription list still shows 10 and the limit is unchanged

#### Scenario: Unauthenticated
- **WHEN** the events route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Browser-compatible User-Agent fallback
Subscription fetches SHALL identify as `OpenTodo/<version>` in the User-Agent header. When a feed answers 400, 403 or 406 to that, the server SHALL send the same request once more with a fixed browser-compatible User-Agent, and the second answer SHALL be the outcome of the fetch. No other status and no transport error SHALL be retried, and a fetch SHALL never send more than two requests for this reason. When the retry succeeds, the server SHALL remember it for that subscription and send the browser-compatible User-Agent first on later fetches, until the subscription's address changes. This state is kept on the server with the subscription, never synced and never returned by the API; devices are unaffected, online or offline, and there is nothing to converge.

#### Scenario: Exchange on-premises refuses the OpenTodo User-Agent
- **WHEN** a feed answers 400 to `OpenTodo/<version>` and 200 to the browser-compatible User-Agent
- **THEN** the first fetch succeeds after one retry, and the next fetch sends the browser-compatible User-Agent directly

#### Scenario: A feed that refuses everything
- **WHEN** a feed answers 400 to every request
- **THEN** the fetch sends exactly two requests and fails with `http_400`, and nothing is remembered

#### Scenario: Not found is not retried
- **WHEN** a feed answers 404
- **THEN** the fetch sends one request and fails with `http_404`

#### Scenario: A new address starts over
- **WHEN** a subscription that uses the browser-compatible User-Agent gets a new address
- **THEN** its next fetch identifies as `OpenTodo/<version>` first

### Requirement: Spans in the task feed
In the personal task feed, a task drawn as a span (OpenSpec `multi-day-tasks`) SHALL be an all-day event with `DTSTART;VALUE=DATE` its start date and `DTEND;VALUE=DATE` the day after its do-on date, and a recurring span SHALL keep that length on every occurrence the `RRULE` produces.

#### Scenario: Span in the feed
- **WHEN** a task is a span from 2026-11-03 to 2026-11-05 and a calendar app fetches the feed
- **THEN** the feed holds an all-day event with `DTSTART;VALUE=DATE:20261103` and `DTEND;VALUE=DATE:20261106`

#### Scenario: Not a span
- **WHEN** a task has the start `2026-11-03`, is due `2026-11-05` without a time, and is not a span
- **THEN** the feed holds an all-day event on 2026-11-05 only, as before

### Requirement: Events in the Week agenda
Below 640 px, where the Week is a vertical agenda, each day SHALL list the events of the enabled subscriptions that are on it in the viewer's zone, by the rules of "Events drawn in Day and Week": all-day and multi-day occurrences after the day's spans, on each day they cover, saying "all day", and timed occurrences among the day's timed tasks at their start time, with the part inside the day for an event crossing midnight. Each event SHALL be a row of the agenda's touch height in the event shape (sunken fill, hatched leading edge, the calendar's dot; a dashed outline when free) showing its time, summary and length, read-only, reachable with Tab and opening the same details popover. A day holding only events SHALL not show the empty "Nothing planned." line. Events SHALL never take part in the agenda's selection or keyboard order. The agenda SHALL draw them from the device cache, offline included, as Day and Week do.

#### Scenario: Meeting between two tasks on a phone
- **WHEN** a phone shows the Week and the 18th holds a task at 08:30, a "Team sync" event from 10:00 to 11:00 and a task at 14:00
- **THEN** the 18th lists the 08:30 task, then "Team sync" with 10:00 and 1h, then the 14:00 task, and tapping "Team sync" opens its details and writes nothing

#### Scenario: All-day event on a phone
- **WHEN** a two-day all-day "Offsite" covers the 19th and 20th and those days hold no task
- **THEN** both days list "Offsite" as an all-day row and neither shows "Nothing planned."

#### Scenario: Disabled calendar on a phone
- **WHEN** an event belongs to a disabled subscription
- **THEN** no row is shown for it

### Requirement: Events in the Month
The Month SHALL show the events of the enabled subscriptions on the days they cover in the viewer's zone, by the rules of "Events drawn in Day and Week". In a cell they SHALL follow the day's tasks, projected occurrences and deadlines, all-day ones first, then timed ones in start order, each a compact read-only row in the event shape showing its start time when timed and its summary, and SHALL take part in the cell's "+N more" like its other rows. A cell's accessible name SHALL count its events apart from its tasks ("2 tasks, 2 events"). Events SHALL not be dragged, moved with the arrows, selected with `j` / `k`, or counted in the cell's task count; they count toward the cell's capacity only as "Count meetings in capacity" says. Below 640 px a cell holding events SHALL show a small hollow ring under its count, and the focused day's list under the grid SHALL list its events after its tasks as rows of the touch height. The Month SHALL fetch the events for the weeks it shows, and SHALL show the Calendars toggle and the calendars' freshness in its header as Day and Week do. Offline, the cached events SHALL be drawn and days outside the cache SHALL show none.

#### Scenario: Events after tasks inside "+N more"
- **WHEN** the 18th holds two tasks and the events "Team sync" at 10:00 and "Lunch" at 12:00, and a cell fits three rows
- **THEN** the cell shows the two tasks and "+2 more", and expanding it shows "10:00 Team sync" and "12:00 Lunch" after them

#### Scenario: Multi-day all-day event in the month
- **WHEN** a two-day all-day "Offsite" covers the 19th and 20th
- **THEN** the cells of the 19th and 20th show "Offsite" without a time and the 21st does not

#### Scenario: Month on a phone
- **WHEN** a phone shows the Month and the 18th holds an event and no task
- **THEN** the 18th's cell shows the ring and no count, and focusing it lists the event under the grid instead of "Nothing planned."

#### Scenario: Stacked months
- **WHEN** a device shows six months
- **THEN** the events of all six months are fetched and shown

### Requirement: No event requests while calendars are off
A device SHALL read the calendar feeds and calendar sync owner switches before it requests `GET /api/v1/calendar-feeds/events` from a cache refresh, a live calendar signal, a reconnect or Today's agenda. While both switches are off the device SHALL make no events request and SHALL resolve the refresh as unsuccessful. It SHALL delete the cached occurrences, subscriptions and cached window in that case, so events from a period when calendars were on are not drawn, and the next refresh after either switch is on SHALL fetch events again. When the switches cannot be read (offline, an older server or a failed settings read), the device SHALL treat the state as unknown and make the events request; a failed events request SHALL keep the existing cache as before.

#### Scenario: Both switches off
- **WHEN** the default install has both calendar feeds and calendar sync off and the app starts or reconnects
- **THEN** no request reaches `/api/v1/calendar-feeds/events`, no 404 `feeds_disabled` is logged, and any cached events and subscriptions are removed from the device

#### Scenario: One switch on
- **WHEN** the owner enables calendar sync while feeds stay off and the device next refreshes or opens Day
- **THEN** the device asks for events and draws them, because the server's events route allows either switch

#### Scenario: Switches unreadable
- **WHEN** the device is offline or the server answers the switch read with an error
- **THEN** the device still attempts the events request when it has a window, and keeps its cached events if that request fails

#### Scenario: Turning calendars off
- **WHEN** the owner turns the last calendar switch off and a signed-in device refreshes
- **THEN** the cached events and subscriptions are cleared and the agenda and grid show no calendar events until a switch is on again

### Requirement: Calendars shown per workspace
The "Calendars" menu SHALL list, after the device switch, one checkable row per enabled calendar (subscriptions and calendar sync calendars), by name, with the calendar's colour dot and no other text, checked while the calendar is shown in the current workspace. Below 768 px the same rows SHALL follow the page menu's "Calendars" item. Choosing a row SHALL hide or show that calendar's events in the current workspace only, in Day, Week, Plan, Month, Year and in Today's and Upcoming's agenda, and the menu SHALL stay open. The choice SHALL be the synced preference `user_prefs.calendars_hidden`: a JSON object from workspace id to the ids of the calendars hidden there, written as one operation locally first, so it works offline, reaches the account's other devices with sync and converges by last-writer-wins. A calendar or workspace not in the object SHALL be shown, so a new calendar and a new workspace start with every calendar shown. While the device switch is off the rows SHALL show unchecked and disabled, and a row SHALL do nothing until the current workspace is known. A value that is not such an object SHALL read as nothing hidden and SHALL not be rewritten until the user changes a row. Ids of deleted calendars or workspaces SHALL be ignored on read; a write SHALL drop unknown calendar ids from the current workspace's entry only and keep every other workspace's entry unchanged, so hides made on a device that knows a workspace or calendar this one has not seen survive. Hidden calendars SHALL still count as busy for free time and for the assistant.

#### Scenario: Hide a calendar in one workspace
- **WHEN** the user, in the Personal workspace, opens "Calendars" in the Week and unchecks Work
- **THEN** Work's events disappear from the Week, the menu stays open with Work unchecked and Family checked, and one `user_prefs` operation is queued

#### Scenario: Switch workspace
- **WHEN** Work is hidden in Personal and the user switches to the Work workspace
- **THEN** Work's events show again, and switching back to Personal hides them

#### Scenario: A new calendar
- **WHEN** the user hid Work in Personal and then subscribes to a Holidays calendar
- **THEN** Holidays shows in every workspace, checked in the menu

#### Scenario: Device switch over the rows
- **WHEN** the user unchecks "Show calendar events" with Family checked
- **THEN** no calendar's events show on this device, the rows show unchecked and disabled, and checking it again shows Family and leaves Work hidden in Personal

#### Scenario: Stale ids
- **WHEN** the stored value names a deleted calendar in the current workspace and a workspace this device does not list, and the user hides Family
- **THEN** both are ignored while drawing, and the written value drops the deleted calendar from the current workspace and keeps the other workspace's entry as it was

#### Scenario: Another device's hides survive
- **WHEN** the laptop hid a calendar in a workspace the phone has not synced yet, and the phone hides Family in Personal
- **THEN** the written value still holds the laptop's hide

#### Scenario: From another device
- **WHEN** the user hides Work in Personal on their laptop, and the phone syncs
- **THEN** the phone no longer shows Work's events in Personal, also after going offline

#### Scenario: Free time unaffected
- **WHEN** Work is hidden in the current workspace and the assistant looks for free time
- **THEN** Work's busy events still block that time

### Requirement: Sharing a subscription with a workspace
A user SHALL be able to share a subscription of theirs with one workspace they are a member of, with `workspaceId` in `POST /api/v1/calendar-feeds/subscriptions` and in `PATCH …/{id}`, where `null` takes it back, and with "Share with" at the subscription in Settings. Every member of that workspace SHALL then get its events, name and colour like those of their own subscriptions. Only the user who added it SHALL see its URL, change it, refresh it or delete it, and it SHALL count toward their limit alone. It SHALL stop being shared, and stay theirs, when they leave the workspace or the workspace is deleted. Sharing is server data like the subscription: never an operation, never synced, never exported, so it needs a connection, and the last change wins. Events that a device has cached SHALL stay readable offline and SHALL go with its next refresh once they are no longer shared. Calendars of a calendar sync connection SHALL NOT be shareable.

#### Scenario: The school calendar
- **WHEN** Alice shares her subscription "School" with the workspace Family, of which Bob is a member
- **THEN** Bob's Day and Week show School's events after their next refresh, and nobody outside Family gets them

#### Scenario: The address stays secret
- **WHEN** Bob lists the subscriptions
- **THEN** School is there with its name, its colour, the workspace and `"mine": false`, and its `url` is empty

#### Scenario: Bob cannot change it
- **WHEN** Bob changes, refreshes or deletes School
- **THEN** the response is a 403 `forbidden` error and nothing changes

#### Scenario: A workspace that is not yours
- **WHEN** a user shares a subscription with a workspace they are not a member of, or that does not exist
- **THEN** the response is a 404 `not_found` error and nothing changes

#### Scenario: Leaving
- **WHEN** Alice leaves Family or is removed from it
- **THEN** Bob no longer gets School's events, and Alice still does

#### Scenario: Unauthenticated
- **WHEN** a subscription is shared without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Shared calendars and tokens limited to workspaces
A token limited to workspaces SHALL be allowed on the subscription routes and on the events route, and SHALL only reach subscriptions that are shared with a workspace in its reach: the list and the events hold no others, also not the account's own, and no calendar of a calendar sync connection. A full token SHALL create a subscription only with a `workspaceId` in its reach, and SHALL change or delete only its account's subscriptions shared there, without moving them out of its reach. The task feed routes and the switch SHALL stay closed to it.

#### Scenario: A household app
- **WHEN** an app with Bob's token for Family reads the events of today
- **THEN** it gets School's events and none of Bob's private calendars

#### Scenario: A private subscription
- **WHEN** that token posts a subscription without `workspaceId`, or with a workspace outside its reach
- **THEN** the response is a 403 `token_restricted` error and nothing is stored

#### Scenario: Outside reads as missing
- **WHEN** that token names a subscription that is not shared with Family
- **THEN** the response is a 404 `not_found` error

### Requirement: Habits in the task feed
A user with a feed URL SHALL be able to keep habits out of the task feed through Settings ("Include habits", on by default) and `PATCH /api/v1/calendar-feeds/feed` with `{includeHabits: false}`; `GET`, `POST` and `PATCH` SHALL answer the choice as `feed.includeHabits`. While it is off, `GET /feeds/{secret}/tasks.ics` SHALL leave out every habit and keep every other task, and its `ETag` SHALL differ from the one served while it was on. The choice is server data beside the feed token, never an op: rotating or revoking the URL SHALL keep it. The switch needs a connection like the rest of the feed settings and is read again on the next load.

#### Scenario: Habits left out
- **WHEN** a user with a daily habit and a dated task turns "Include habits" off
- **THEN** the next fetch of the feed holds the task and no event for the habit

#### Scenario: Default
- **WHEN** a user creates a feed URL without touching the switch
- **THEN** the feed holds habits and `feed.includeHabits` is true

#### Scenario: Rotate keeps the choice
- **WHEN** a user who left habits out rotates the feed URL
- **THEN** the new URL's feed leaves habits out too

#### Scenario: No feed
- **WHEN** `PATCH /api/v1/calendar-feeds/feed` is sent while the user has no feed URL
- **THEN** the response is a 404 `not_found` error and nothing is stored

#### Scenario: Invalid body
- **WHEN** the body's `includeHabits` is missing or not a boolean
- **THEN** the response is a 400 `invalid_input` error naming `includeHabits`

#### Scenario: Unauthenticated
- **WHEN** `PATCH /api/v1/calendar-feeds/feed` is sent without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Guests of cached events
The server SHALL keep the guests of a cached event (the name and the address of each attendee and of the organiser, without rooms and resources, at most 50, a name of at most 200 characters and an address of at most 254, without control characters) only while the person whose calendar it is has People on. After People is turned on, the next refresh of a calendar SHALL read it in full even when it has not changed; after it is turned off, the guests SHALL not be served and the next refresh SHALL delete them. `GET /api/v1/calendar-feeds/events` SHALL serve them as `guests: [{name, email}]` to that person's sessions and full-access tokens only: never to a member the calendar is shared with, to a `read` or `agent` token, or to a token limited to workspaces. They SHALL never be an operation nor part of an export.

#### Scenario: Someone who uses People
- **WHEN** a user with People on reads an event with the attendees Marco and a meeting room
- **THEN** the event has `guests` with Marco and the organiser, and not the room

#### Scenario: People off
- **WHEN** a user who never turned People on refreshes a calendar whose events have attendees
- **THEN** no guest is stored and no event has `guests`

#### Scenario: Turned on later
- **WHEN** a user turns People on and the calendar answers that it has not changed since the last read
- **THEN** the refresh asked for it without conditions and its guests are stored

#### Scenario: Turned off
- **WHEN** the user turns People off
- **THEN** the next answer has no `guests`, and the next refresh deletes the stored ones

#### Scenario: A calendar shared with a workspace
- **WHEN** a member with People on reads the events of a calendar somebody else shared with the workspace
- **THEN** its events have no `guests`

#### Scenario: An AI tool's token
- **WHEN** a `read` or an `agent` token reads the events
- **THEN** no event has `guests`

#### Scenario: Not signed in
- **WHEN** the events are requested without credentials
- **THEN** the response is a 401 `unauthorized` error
