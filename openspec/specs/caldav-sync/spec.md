# caldav-sync Specification

## Purpose
Defines the CalDAV endpoint through which calendar clients read and write a user's tasks as VTODO resources: how it is enabled, how clients authenticate, how projects appear as calendars, how properties map to task fields, and how writes, deletions, ETags and sync tokens relate to the operation log so that CalDAV clients converge with every other device.

## Requirements

### Requirement: Off by default, enabled by the owner
The CalDAV endpoint SHALL be disabled until the owner enables it in Settings or through the optional `OPENTODO_CALDAV=true` preset, which applies on first start only. While disabled, every path under `/dav/` and `/.well-known/caldav` SHALL answer 404, the host root SHALL answer WebDAV methods as the web app does (405 without DAV headers) and `/principals/` SHALL answer 404. Enabling or disabling SHALL take effect without a restart and SHALL be recorded as a server setting. Every signed-in user SHALL be able to read whether the endpoint is enabled and its address; only the owner SHALL change it.

#### Scenario: Disabled endpoint
- **WHEN** CalDAV is not enabled and a client requests `/dav/`
- **THEN** the response is 404 and no authentication is attempted

#### Scenario: Disabled root probe
- **WHEN** CalDAV is not enabled and a client sends `PROPFIND /` or `PROPFIND /principals/x/`
- **THEN** the root answers 405 without a `DAV` header and `/principals/x/` answers 404, so nothing reveals the endpoint

#### Scenario: Member cannot enable
- **WHEN** a member calls the route that changes the CalDAV setting
- **THEN** the response is a 403 `forbidden` error and the setting is unchanged

#### Scenario: Invalid setting
- **WHEN** the owner sends a CalDAV setting without a boolean `enabled`
- **THEN** the response is a 400 `invalid_input` error and the setting is unchanged

### Requirement: App passwords
A signed-in user SHALL be able to create, list (with creation, last-use and revocation times) and revoke named app passwords in Settings and via `GET`/`POST /api/v1/app-passwords`, `DELETE /api/v1/app-passwords/{id}`. Creating one SHALL require a recent sign-in like creating an API token. The secret SHALL be shown once and stored only as a hash. Creating and revoking SHALL be recorded in the audit log as `app_password.created` and `app_password.revoked`.

#### Scenario: Connect a calendar client
- **WHEN** a user creates an app password and configures a client with their email, that password and the server URL
- **THEN** the client discovers the user's calendars and the app password's last-use time is updated

#### Scenario: App password routes require a session or token
- **WHEN** `/api/v1/app-passwords` is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: CalDAV authentication
The CalDAV endpoint SHALL accept HTTP Basic authentication with the account email and an app password only; account passwords, session cookies and API tokens SHALL be refused there, and app passwords SHALL be refused by the REST API. Failures SHALL be rate limited per client address. Deactivating an account SHALL revoke its app passwords.

#### Scenario: Account password refused
- **WHEN** a client authenticates to `/dav/` with the account password instead of an app password
- **THEN** the response is 401 with a `WWW-Authenticate: Basic` challenge and nothing is revealed about the account

#### Scenario: Revoked app password
- **WHEN** a revoked app password is presented
- **THEN** the response is 401 and the attempt counts toward the rate limit

#### Scenario: Deactivated account
- **WHEN** the owner deactivates an account that uses a calendar client
- **THEN** the client's next request is answered 401

### Requirement: Discovery and calendar collections
The endpoint SHALL support discovery (`/.well-known/caldav`, current-user-principal, calendar-home-set) and SHALL expose one calendar collection per non-archived, non-deleted project the user can see in every workspace (their own and the shared projects they are a member of) plus one `Inbox` calendar per workspace, each reporting its display name, colour, that it supports only VTODO, the user's privileges, a CTag and a sync token. A project calendar's display name SHALL be the project's name. The Inbox calendar's display name SHALL be the word the app shows for Inbox in the user's language: the language chosen in Settings (`user_prefs.language`), else the first shipped language of the request's `Accept-Language`, else English ("Eingang" in German); a change of language SHALL rename the list at the next listing, at the same path. The Inbox SHALL still not be renamed by a client. Outside the account's default workspace a calendar's display name SHALL be prefixed with the workspace name ("Work · Website", "Work · Inbox"); in the default workspace names are unchanged, so existing clients keep their calendars. The well-known redirect SHALL carry an absolute `Location`: `OPENTODO_BASE_URL` when configured, otherwise the origin the client asked for (the request's scheme and host, or a trusted proxy's `X-Forwarded-Proto` and `X-Forwarded-Host`). A `PROPFIND` on the host root SHALL redirect the same way to `/dav/`, an `OPTIONS` on the host root SHALL report the `DAV` capabilities, and `/principals/…` SHALL redirect to the same path under `/dav/`, so a client that probes the host root finds the principal. Calendars of shared projects SHALL be read-only for viewers. Another user's paths SHALL answer 404.

#### Scenario: List calendars
- **WHEN** an authenticated client performs discovery and lists the calendar home
- **THEN** it receives the Inbox calendar and one calendar per active project it can see, with name and colour, and none of other users' unshared projects

#### Scenario: Well-known redirect behind a proxy
- **WHEN** a client on a server without `OPENTODO_BASE_URL` sends `PROPFIND /.well-known/caldav` through a trusted proxy that forwards `X-Forwarded-Host: tasks.example.com` and `X-Forwarded-Proto: https`
- **THEN** the response is 301 with `Location: https://tasks.example.com/dav/`

#### Scenario: Apple client probes the root
- **WHEN** a client sends `OPTIONS /`, then `PROPFIND /` and `PROPFIND /principals/<user id>/`
- **THEN** the `OPTIONS` answers 200 with `DAV: 1, 3, calendar-access`, and each `PROPFIND` answers 301 with an absolute `Location` of `/dav/` and `/dav/principals/<user id>/` respectively

#### Scenario: Archived project hidden
- **WHEN** a project is archived in the app
- **THEN** the next calendar listing no longer includes it and clients that held it see it as removed

#### Scenario: Viewer is read-only
- **WHEN** a viewer of a shared project PUTs or DELETEs a resource in its calendar
- **THEN** the response is 403 and nothing changes

#### Scenario: Two workspaces
- **WHEN** a user with the default workspace "Personal" (projects Garden, Inbox) and the workspace "Work" (project Website) lists the calendar home
- **THEN** it holds "Garden", "Inbox", "Work · Website" and "Work · Inbox", and a VTODO created in "Work · Inbox" becomes a task in Work's Inbox

#### Scenario: Project moved between workspaces
- **WHEN** "Garden" is moved from Personal to Work
- **THEN** the next listing names its calendar "Work · Garden" at the same path with the same resources, and clients see a renamed calendar, not a removed one

#### Scenario: Inbox in the user's language
- **WHEN** a user whose language in Settings is German, with the workspace "Work", lists the calendar home from a client that sends `Accept-Language: fr-FR`
- **THEN** the Inbox calendars are named "Eingang" and "Work · Eingang", project calendars keep their names, and a `PROPPATCH` of the Inbox's display name is still refused with 403

### Requirement: Property mapping
Each task SHALL be one VTODO resource, by default `<task-id>.ics` with UID equal to the task id; a client-chosen resource name or a UID that is not a usable task id SHALL be kept. The mapping SHALL be: SUMMARY↔title, DESCRIPTION↔description, DUE and DTSTART↔due and deadline (see "Deadline mapping" and "Inbound date shapes"), ESTIMATED-DURATION↔estimate_minutes (see "Estimate mapping"), VALARM↔reminders (see "Alarms as reminders"), PRIORITY↔priority (1→1, 2→5, 3→9, 4→0; inbound 1–4→1, 5→2, 6–9→3, 0→4), STATUS/COMPLETED↔completed_at, CATEGORIES↔labels by name, RELATED-TO (parent)↔parent_id, CREATED↔created_at.

#### Scenario: Due date with time
- **WHEN** a task due `2026-10-11` at `09:30` and without a deadline is fetched
- **THEN** the VTODO carries `DUE:20261011T093000` with no time zone and no DTSTART, and a client in any time zone shows 09:30 on that date

#### Scenario: Priority round trip
- **WHEN** a client sets PRIORITY 5 on a task
- **THEN** the task has priority 2 in the app and is served back with PRIORITY 5

#### Scenario: Priority between the named values
- **WHEN** a client sets PRIORITY 4 on one task and PRIORITY 6 on another
- **THEN** the first has priority 1 in the app and the second priority 3, the high and low of RFC 5545

#### Scenario: Estimate and reminder in the mapping
- **WHEN** a task with a 45-minute estimate and a "30 minutes before" reminder is fetched
- **THEN** the VTODO carries `ESTIMATED-DURATION:PT45M` and one VALARM with `TRIGGER:-PT30M`, and neither appears a second time as preserved client data

### Requirement: Due forms and recurrence
A task without a deadline SHALL be served with DUE = its due date: DATE for a due without time, floating DATE-TIME for a floating due with time, and for a zoned due the same instant as a UTC DATE-TIME (`…Z`, no VTIMEZONE) when the task does not repeat, or DATE-TIME with TZID when it repeats, so its occurrences follow the zone's daylight saving time. A TZID SHALL be served with a VTIMEZONE placed before the VTODO whose TZID equals the IANA name and which defines the zone by its current yearly rules (one STANDARD and one DAYLIGHT observance with a yearly RRULE and a DTSTART in 1970, or one STANDARD observance for a zone without daylight saving time), or, for a zone whose transitions follow no yearly weekday rule, by one-off observances from the year of the due through the following four. Inbound, a UTC DATE-TIME on a task whose due is fixed to another zone SHALL be read in the task's zone: the instant the server served SHALL leave the due exactly as it is and write no operation, and another instant SHALL set the wall date and time it falls on in that zone, keeping the zone; a DATE-TIME with a TZID SHALL set that zone as before. Nothing is stored for this: the zone stays the task's own field, every device converges on the written value by the usual last-writer-wins rule, and a device offline in the meantime receives it on its next sync. A due with a time SHALL also be served with DTSTART equal to DUE, so clients that schedule by DTSTART show it as scheduled; a due without time SHALL be served without DTSTART. Inbound, a VTODO with only DUE SHALL set the due date of a task without a deadline, and a VTODO with DTSTART and a duration (`ESTIMATED-DURATION` or `DURATION`) and no DUE SHALL set the due date from DTSTART (see "Inbound date shapes"). RRULE SHALL map to the task's recurrence rule where the recurrence grammar expresses it, and completing a recurring task through CalDAV SHALL behave as completing it in the app. A rule with `for N times` SHALL be served with `UNTIL` set to the date of its last remaining occurrence instead of `COUNT`, and an inbound RRULE equal to the one served SHALL leave the rule unchanged. A recurring task SHALL be served with one `EXDATE` listing every exception date of the series (OpenSpec `recurring-tasks`, "Exceptions come from the records") on or after its due date, in the form of its DTSTART, and each open occurrence record SHALL be served as its own VTODO. A recurring task SHALL keep its due date when a client sends back the served DTSTART without the DUE. A client that completes one occurrence as an override (a VTODO with RECURRENCE-ID and STATUS:COMPLETED next to the unchanged series) SHALL complete that occurrence as completing it in the app does: when the override's date is the task's due date, the current occurrence and the series moves on; when it is a later occurrence date, that occurrence alone. An override with `STATUS:CANCELLED`, and a date added to the series' `EXDATE`, SHALL skip that occurrence; a date removed from `EXDATE` SHALL turn its skipped record into an open occurrence. An override that changes `DUE`, `DTSTART`, `SUMMARY` or `PRIORITY` SHALL move or edit that occurrence alone. An override of a date that is not an occurrence date of the series, or is before its due date, SHALL change nothing. Overrides SHALL NOT be stored; the next fetch serves the series with the EXDATE and any open record as its own object.

#### Scenario: Zoned due
- **WHEN** a client sends `DUE;TZID=Europe/Berlin:20261011T093000` and no DTSTART
- **THEN** the task's due is 09:30 on 2026-10-11 fixed to `Europe/Berlin`, it has no deadline, and it is served back with `DUE:20261011T073000Z` and `DTSTART:20261011T073000Z`, without a VTIMEZONE

#### Scenario: Zoned due echoed in UTC
- **WHEN** a task due 2026-07-10 at 09:00 fixed to `Europe/Berlin` is fetched by Apple Reminders and sent back unchanged with `DUE:20260710T070000Z`
- **THEN** no operation is written and the task stays due at 09:00 fixed to `Europe/Berlin`

#### Scenario: Zoned due moved in UTC
- **WHEN** the client sends the same task back with `DUE:20260711T083000Z` and `DTSTART:20260711T083000Z`
- **THEN** the task is due 2026-07-11 at 10:30 fixed to `Europe/Berlin`, written as one operation with the CalDAV device id

#### Scenario: Zoned repeating task
- **WHEN** a task due 2026-07-10 at 09:00 fixed to `Europe/Berlin` that repeats every week is fetched
- **THEN** the VTODO carries `DUE;TZID=Europe/Berlin:20260710T090000`, and a VTIMEZONE before it with `TZID:Europe/Berlin`, a DAYLIGHT observance with `RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU` and a STANDARD observance with `RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU`

#### Scenario: Recurring task
- **WHEN** a client sends `RRULE:FREQ=WEEKLY` on a task and later marks it completed
- **THEN** the task's rule is `every week`, and the completion records an occurrence and moves the task to its next due date as in the app

#### Scenario: Recurring task moved by a client that writes no DUE
- **WHEN** a recurring task due 2026-10-13 at 09:00 was served with `DTSTART` = `DUE` and a client sends it back with `DTSTART:20261014T090000`, `ESTIMATED-DURATION:PT1H` and no `DUE`
- **THEN** the task is due 2026-10-14 at 09:00, keeps its rule, and every device shows the new date after sync; nothing is cleared

#### Scenario: Scheduled from an undated task
- **WHEN** a task with no dates is sent back by a client with `DTSTART:20261020T140000` and `ESTIMATED-DURATION:PT30M` and no `DUE`
- **THEN** the task is due 2026-10-20 at 14:00 with a 30-minute estimate, written as operations, and is served back with `DUE:20261020T140000` and `ESTIMATED-DURATION:PT30M`

#### Scenario: Occurrence completed as an override
- **WHEN** a task due 2 November repeats every day and a client sends the series unchanged with an override `RECURRENCE-ID;VALUE=DATE:20261102` that has `STATUS:COMPLETED`
- **THEN** an occurrence record for 2 November is added to Completed, the task stays open and is due 3 November, and it is served back without the override

#### Scenario: Override of another day
- **WHEN** the same client sends a completed override for 5 November while the task is due 2 November
- **THEN** the occurrence of 5 November is added to Completed, the task stays due 2 November, and it is served back with `EXDATE;VALUE=DATE:20261105` and without the override

#### Scenario: Due date with time
- **WHEN** a task due `2026-10-11` at `09:30` and without a deadline is fetched
- **THEN** the VTODO carries `DUE:20261011T093000` and `DTSTART:20261011T093000` with no time zone, and a client in any time zone shows 09:30 on that date

#### Scenario: Due date without time
- **WHEN** a task due `2026-10-11` without a time and without a deadline is fetched
- **THEN** the VTODO carries `DUE;VALUE=DATE:20261011` and no DTSTART

#### Scenario: Exceptions served
- **WHEN** a task with `every monday` due 2026-10-12 at 09:00 has a skipped record for the 19th and an open record of the 26th moved to the 27th
- **THEN** it is served with `EXDATE:20261019T090000,20261026T090000`, and the moved occurrence is served as its own VTODO due 2026-10-27

#### Scenario: Client deletes one occurrence
- **WHEN** a client adds `20261019T090000` to the series' `EXDATE`
- **THEN** the occurrence of the 19th is skipped, every device stops showing it, and the series keeps its due date

#### Scenario: Counted rule served with an end date
- **WHEN** a task with `every day for 5 times` and two done records is due 2026-10-12 and is fetched
- **THEN** its RRULE is `FREQ=DAILY;UNTIL=20261014`, and sending that RRULE back leaves the rule `every day for 5 times`

#### Scenario: Override for a date that is not an occurrence
- **WHEN** a client sends a completed override for a Tuesday of a series with `every monday`
- **THEN** nothing is completed and the series is unchanged

### Requirement: Deadline mapping
A task with a deadline SHALL be served with DUE = the deadline as a DATE and, when it has a due date, DTSTART = the due date in the forms above. A deadline that would put DUE before DTSTART, one on an earlier day than the due date or on the day of a due time, SHALL NOT be served: such a task SHALL be served with DTSTART equal to DUE, the due date, and that DTSTART SHALL NOT be stored as client data; the deadline stays on the task. Inbound, DTSTART and DUE that differ SHALL set the due date from DTSTART and the deadline from the date of DUE, except when the task has no deadline and the DUE is exactly its current due date, time and zone (the DUE this server served): then the client moved the task and the due date follows DTSTART with no deadline written. Equal DTSTART and DUE SHALL set the due date only. A DUE without DTSTART on a task that has a deadline SHALL set the deadline and clear the due date. A VTODO without DUE SHALL never clear the deadline: on a task that has one, DTSTART with a duration sets the due date and keeps the deadline, and a VTODO with neither DUE nor DTSTART keeps both dates as they are (see "Inbound date shapes").

#### Scenario: Deadline served
- **WHEN** a task due `2026-10-13` at `09:30` with the deadline `2026-10-17` is fetched
- **THEN** the VTODO carries `DTSTART:20261013T093000` and `DUE;VALUE=DATE:20261017`, and a calendar client shows it starting on the 13th and due on the 17th

#### Scenario: Deadline without a due date
- **WHEN** a task with no due date and the deadline `2026-10-17` is fetched
- **THEN** the VTODO carries `DUE;VALUE=DATE:20261017` and no DTSTART

#### Scenario: Start and due from a client
- **WHEN** a client PUTs a VTODO with `DTSTART;VALUE=DATE:20261013` and `DUE;VALUE=DATE:20261017`
- **THEN** the task is due 2026-10-13 with the deadline 2026-10-17, written as operations, and devices show both after their next sync

#### Scenario: Timed DUE with a start keeps the day
- **WHEN** a client PUTs `DTSTART:20261013T090000` and `DUE:20261017T170000`
- **THEN** the task is due 2026-10-13 at 09:00 with the deadline 2026-10-17, and the resource is served back with `DUE;VALUE=DATE:20261017`

#### Scenario: Recurring anchor unchanged
- **WHEN** a recurring task without a deadline is fetched
- **THEN** its DTSTART equals its DUE as before, and a client sending that pair back leaves the task without a deadline

#### Scenario: Deadline-only task edited in a client
- **WHEN** a task with the deadline `2026-11-20` and no due date is edited in a client that sends back only its `DUE;VALUE=DATE:20261120` with a new SUMMARY
- **THEN** the task keeps the deadline `2026-11-20`, has no due date and has the new title

#### Scenario: Deadline task moved by a client that writes no DUE
- **WHEN** a task due 2026-10-13 with the deadline 2026-10-17 was served with `DTSTART` and `DUE` and a client sends it back with `DTSTART;VALUE=DATE:20261015`, `ESTIMATED-DURATION:PT2H` and no `DUE`
- **THEN** the task is due 2026-10-15, keeps the deadline 2026-10-17, gains a 2-hour estimate, and is served back with `DTSTART;VALUE=DATE:20261015` and `DUE;VALUE=DATE:20261017`

#### Scenario: Timed task moved by a client that echoes the served DUE
- **WHEN** a task due 2026-10-22 at 14:00 without a deadline was served with `DTSTART` = `DUE` and a client sends it back with `DTSTART:20261023T100000`, `DUE:20261022T140000` and `ESTIMATED-DURATION:PT30M`
- **THEN** the task is due 2026-10-23 at 10:00 with a 30-minute estimate and still has no deadline

#### Scenario: Recurring task moved by a client that echoes the served DUE
- **WHEN** a recurring task due 2026-10-13 at 09:00 was served with `DTSTART` = `DUE` and a client sends it back with `DTSTART:20261014T090000`, `DUE:20261013T090000` and its `RRULE`
- **THEN** the task is due 2026-10-14 at 09:00, keeps its rule and has no deadline

#### Scenario: Due-date task scheduled by a client that echoes the served DUE
- **WHEN** a task due 2026-10-22 without a time and without a deadline is sent back with `DTSTART:20261021T150000` and `DUE;VALUE=DATE:20261022`
- **THEN** the task is due 2026-10-21 at 15:00 and has no deadline

#### Scenario: A changed DUE is a deadline
- **WHEN** a task due 2026-10-21 at 15:00 without a deadline is sent back with `DTSTART:20261021T150000` and `DUE;VALUE=DATE:20261031`
- **THEN** the task keeps its due date and gains the deadline 2026-10-31

#### Scenario: Deadline before the due date not served
- **WHEN** a task due `2026-12-20` at `18:00` with the deadline `2026-12-18` is fetched
- **THEN** the VTODO carries `DUE:20261220T180000` and `DTSTART:20261220T180000`, so no client sees DUE before DTSTART, and a client sending it back with both moved to the 21st leaves the task due 2026-12-21 at 18:00 with the deadline 2026-12-18

### Requirement: Unmapped properties preserved
Properties not in the mapping, including X- properties, RRULEs the recurrence grammar cannot express, a DTSTART that sets nothing (see "Inbound date shapes") and alarms the alarm mapping cannot express, SHALL be stored in the task's `ical_extra` field and returned unchanged. A property the mapping consumes (ESTIMATED-DURATION, a mapped VALARM, a DTSTART equal to a DUE with a time, which this server serves itself) SHALL NOT also be stored there.

#### Scenario: Alarm survives a round trip
- **WHEN** a client adds a VALARM with `ACTION:AUDIO` and `REPEAT:3` (one the alarm mapping cannot express) to a task and another device later edits the title
- **THEN** the next fetch of the task still contains that VALARM unchanged and the new title, and the task has no reminder from it

#### Scenario: Mapped alarm is not duplicated
- **WHEN** a client adds a VALARM with `TRIGGER:-PT15M` and `ACTION:DISPLAY` to a task
- **THEN** the task gets one reminder, the next fetch carries exactly one VALARM for it, and `ical_extra` holds no VALARM

#### Scenario: Served start echoed back
- **WHEN** a client sends back a timed task with the `DTSTART` equal to `DUE` it was served, and a device later moves the task to another time
- **THEN** the next fetch carries one `DTSTART`, equal to the new `DUE`

### Requirement: Writes become operations
A PUT that creates or changes a VTODO, or a VEVENT read as a task, SHALL be applied as operations with server time and a device id `caldav:<app-password-id>`, one per property whose mapped value differs from the current value, and nothing SHALL be written outside the operation log. A PUT whose mapped values all equal the task's SHALL write no operation and SHALL leave the ETag, the CTag and the sync token unchanged, whatever the order of its properties, its `DTSTAMP`, `LAST-MODIFIED` and `SEQUENCE`; client data kept in `ical_extra` SHALL count as unchanged when it holds the same properties and components in another order, or differs only in the `UID` and `X-WR-ALARMUID` of an alarm kept there. Devices receive the result on their next sync and are woken like after any REST write; offline devices apply it later under last-writer-wins.

#### Scenario: Create from a calendar client
- **WHEN** a client PUTs a new VTODO with a summary and a due date into a project calendar
- **THEN** a task with that id, title, due date and project exists, the response is 201 with an ETag, and other devices show the task after their next sync

#### Scenario: Two calendar apps write back an unchanged task
- **WHEN** two calendar apps on one account each fetch a task and write it back unchanged in their own form, with their properties and alarm lines in another order, new `DTSTAMP`, `LAST-MODIFIED` and `SEQUENCE`, alarms without the served UIDs or with UIDs of their own, a sound alarm kept as client data under a new UID, and their own properties kept from earlier writes in another order
- **THEN** no operation is written, the task's ETag and the calendar's CTag stay the same, and no device syncs because of it

#### Scenario: A real change in another form still writes
- **WHEN** a calendar app that reorders properties writes back a task with one kept property's value changed
- **THEN** `ical_extra` is written with the new value and the ETag changes

#### Scenario: Concurrent edits of different fields converge
- **WHEN** a client changes a task's due date through CalDAV while a device changes its priority offline, and the device then syncs
- **THEN** the app, the device and the CalDAV client all end with the new due date and the new priority

#### Scenario: Invalid calendar data
- **WHEN** a PUT body is not parseable iCalendar, holds a VJOURNAL or VFREEBUSY instead of a VTODO or VEVENT, or holds both a VTODO and a VEVENT
- **THEN** the response is 415 or 403 with a precondition error element and no operation is written

### Requirement: Moves between calendars
Moving a resource between calendars SHALL change the task's `project_id`; a move into a calendar of another sharing scope SHALL create a copy there that keeps the client's UID and tombstone the original.

#### Scenario: Move into a shared project
- **WHEN** a member PUTs a task of their Inbox into the calendar of a shared project they may edit
- **THEN** a copy with the same UID exists in the shared project and the original is in the Trash

### Requirement: ETag, CTag and sync token
Each resource SHALL carry an ETag that changes whenever any of its mapped fields changes on any device; each calendar SHALL carry a CTag and a sync token that change whenever any of its resources changes, is added or is removed. A sync-collection report SHALL return resources changed since the given token and those removed since then (deleted, purged or moved away); a token the server cannot have issued SHALL be refused with `valid-sync-token`.

#### Scenario: Incremental sync
- **WHEN** a client sends a sync-collection report with the token from its last sync after two tasks changed and one was deleted
- **THEN** the report lists the two changed resources with new ETags and the deleted resource as removed, with a new token

### Requirement: Stale writes refused
A PUT with a stale `If-Match`, or with `If-None-Match: *` on an existing resource, SHALL be refused with 412 and SHALL write nothing.

#### Scenario: Stale write refused
- **WHEN** a client PUTs a VTODO with an `If-Match` ETag that no longer matches because a device edited the task
- **THEN** the response is 412, no field changes, and the client's subsequent GET returns the device's version with the new ETag

### Requirement: Deletion and completion through CalDAV
DELETE of a resource SHALL soft-delete the task through a tombstone operation; deleted tasks SHALL not be listed and SHALL answer 404 to GET. Setting STATUS to COMPLETED SHALL set `completed_at`, and clearing it SHALL reopen the task. Completed tasks SHALL remain listed in their calendar so clients can show history.

#### Scenario: Delete from a client
- **WHEN** a client deletes a task's resource
- **THEN** the response is 204, the task carries `deleted_at`, it disappears from every device after sync, and it is still present in the export

#### Scenario: Complete from a client while a device edits offline
- **WHEN** a client marks a task completed through CalDAV and a device that was offline reopens it later with a greater timestamp
- **THEN** after sync the task is open everywhere, because the later operation wins

### Requirement: Calendar management
MKCALENDAR SHALL create a project with the given display name and colour; an extended MKCOL (RFC 5689) whose resource type is a calendar SHALL do the same, by the same rules, and any other MKCOL SHALL be refused with 403 (`DAV:valid-resourcetype`); PROPPATCH of display name or colour SHALL rename or recolour the project (admin or owner role); DELETE of a project calendar SHALL soft-delete the project and move its open tasks to the Inbox (owner role; as copies for a shared project); the Inbox calendar SHALL refuse deletion and renaming. All of these SHALL be recorded as operations.

#### Scenario: Create a list from a client
- **WHEN** a client creates a new calendar named "Garden"
- **THEN** a project "Garden" appears in the sidebar of every device after sync

#### Scenario: Create a list with extended MKCOL
- **WHEN** iOS Reminders creates a new list "Garden" with an extended MKCOL whose resource type is a calendar
- **THEN** the response is 201 and a project "Garden" appears, exactly as with MKCALENDAR

#### Scenario: A collection that is not a calendar
- **WHEN** a client sends MKCOL without a body, or for a resource type other than a calendar
- **THEN** the response is 403 with the `DAV:valid-resourcetype` precondition and nothing changes

#### Scenario: Inbox is protected
- **WHEN** a client attempts to delete or rename the Inbox calendar
- **THEN** the response is 403 and nothing changes

### Requirement: Resource names go with purged tasks
When a task is purged, by a single purge, as part of a purged project, by emptying the Trash or by the retention job, the server SHALL remove any resource name or UID a calendar app chose for it in the same transaction. A database upgraded from an earlier version SHALL lose names of tasks purged before. This is server state outside the op log; offline devices are unaffected and nothing needs to converge.

#### Scenario: Purge a task created by a calendar app
- **WHEN** a task that a calendar app created under its own resource name is deleted and then purged
- **THEN** no resource name for that task remains on the server

#### Scenario: Project purge cascades
- **WHEN** a trashed project whose tasks have client-chosen names is purged
- **THEN** the names of all its tasks are removed together with the tasks

#### Scenario: Retention
- **WHEN** the retention job purges an old trashed task with a client-chosen name
- **THEN** its name is removed in the same transaction

#### Scenario: Upgrade
- **WHEN** a server whose database holds names of already purged tasks starts on the new version
- **THEN** those names are removed and names of existing tasks are kept

### Requirement: Start and evening as calendar properties
A task's start SHALL be served as `X-OPENTODO-START`, with the value `SOMEDAY` or the date as `YYYYMMDD`, and an evening task SHALL carry `X-OPENTODO-EVENING:TRUE`; both SHALL be omitted when unset. A client that sends these properties SHALL set the fields, written as operations like every CalDAV write; an invalid value SHALL be ignored and kept in `ical_extra`. The two properties SHALL never be stored in `ical_extra` when mapped, and `DTSTART` SHALL keep its meaning from the deadlines mapping.

#### Scenario: Someday task served
- **WHEN** a parked task is fetched
- **THEN** the VTODO carries `X-OPENTODO-START:SOMEDAY`, no DUE and no DTSTART

#### Scenario: Deferred evening task from a client
- **WHEN** a client PUTs a VTODO with `X-OPENTODO-START:20261021` and `X-OPENTODO-EVENING:TRUE`
- **THEN** the task's start is `2026-10-21` and its evening flag is set, and devices show both after their next sync

#### Scenario: Unknown value preserved
- **WHEN** a client PUTs `X-OPENTODO-START:LATER`
- **THEN** the task's start is unchanged, the line is kept in `ical_extra`, and the response is 201 or 204 as for any accepted write

#### Scenario: Client without the properties
- **WHEN** a client that never sends X- properties edits the summary of a parked task
- **THEN** the task stays parked, because the properties were absent rather than removed and the write changes only the title

### Requirement: Dependency relations
A task's `blocked_by` SHALL be served as one `RELATED-TO;RELTYPE=DEPENDS-ON` line per blocker, carrying the blocker's UID. Inbound `DEPENDS-ON` relations whose UID resolves to a task of the same calendar scope SHALL become the task's `blocked_by` through the same write path as other properties; relations that do not resolve SHALL be preserved in `ical_extra` and served back unchanged. `RELATED-TO` without a type keeps meaning the parent.

#### Scenario: Blockers served
- **WHEN** a task blocked by two tasks of the same project is fetched
- **THEN** the VTODO carries two `RELATED-TO;RELTYPE=DEPENDS-ON` lines with those tasks' UIDs and its parent relation, if any, unchanged

#### Scenario: Blocker set from a calendar client
- **WHEN** a client PUTs a VTODO with `RELATED-TO;RELTYPE=DEPENDS-ON:<uid of a task in the same calendar>`
- **THEN** the task is blocked by that task in the app after the devices' next sync

#### Scenario: Unknown relation preserved
- **WHEN** a client sends a `DEPENDS-ON` relation whose UID matches no task the user can see
- **THEN** `blocked_by` is unchanged, the line is kept in `ical_extra`, and the next fetch returns it

### Requirement: CalDAV lookups do not scan the account
A CalDAV request SHALL load the user's view once and index it, so that finding a resource by name, a task by UID or a calendar's members does not scan every task. Responses SHALL stay the same. CalDAV writes still go through ops; nothing changes for offline devices or convergence.

#### Scenario: Multiget on a large account
- **WHEN** a client sends a calendar-multiget of 200 hrefs for an account of 2,000 tasks
- **THEN** each href costs a lookup, not a scan of the account, and the response lists the same resources and ETags as before

#### Scenario: Unauthenticated request
- **WHEN** a REPORT arrives without valid app-password credentials
- **THEN** the response is 401 and no view is loaded

### Requirement: Calendar queries encode each task once
A calendar-query SHALL encode each task once. For the plain filter that selects every task (VCALENDAR containing VTODO, no further conditions) it SHALL not parse the encoded data again; any other filter SHALL be evaluated on the calendar data the client would receive. The plain filter also returns a task whose calendar data would not parse back, as PROPFIND and sync-collection already do. The query only reads; devices are unaffected.

#### Scenario: Plain filter
- **WHEN** a client sends a calendar-query with only `comp-filter VCALENDAR` and `comp-filter VTODO`
- **THEN** every task of the calendar is returned without its data being parsed again

#### Scenario: Time-range query
- **WHEN** a client sends a calendar-query with a VTODO time-range
- **THEN** only the tasks whose calendar data falls in the range are returned, as before

### Requirement: Bounded calendar data parsing
The server SHALL parse iCalendar data in time proportional to its size. A logical content line SHALL be at most 64 KB after unfolding, and a body SHALL hold at most eight physical lines per allowed content line; a body over either limit SHALL be refused as invalid calendar data before any write, so nothing changes on the server and the client keeps its local copy to retry or fix. The limits apply to CalDAV resources and to subscribed calendars alike.

#### Scenario: Continuation-line flood
- **WHEN** a client `PUT`s a 1 MB VTODO body made of one property folded into hundreds of thousands of continuation lines
- **THEN** the server refuses it as invalid calendar data within a fraction of a second and no task changes

#### Scenario: Long description
- **WHEN** a client `PUT`s a VTODO whose folded `DESCRIPTION` is 60 KB long
- **THEN** it is accepted and the task's notes hold the whole description

#### Scenario: Over-long line
- **WHEN** a body holds one content line longer than 64 KB after unfolding
- **THEN** the server refuses it as invalid calendar data

### Requirement: Estimate mapping
A task with a duration estimate SHALL be served with `ESTIMATED-DURATION` as an iCalendar duration in hours and minutes (`PT45M`, `PT1H30M`, `P1DT2H` is never produced: the value is expressed in hours and minutes only), and SHALL carry none when it has no estimate. Inbound, an `ESTIMATED-DURATION` SHALL set `estimate_minutes` to its length in whole minutes, rounded up for a value with seconds, and SHALL be refused as invalid calendar data (403 `valid-calendar-data`) when it is negative, zero, not a duration, or longer than the field's limit of 10080 minutes. A VTODO without `ESTIMATED-DURATION` SHALL leave the estimate as it is. The write is an ordinary operation: offline devices receive it on their next sync and the field converges by last-writer-wins like every other field.

#### Scenario: Estimate served
- **WHEN** a task with `estimate_minutes` 90 is fetched
- **THEN** the VTODO carries `ESTIMATED-DURATION:PT1H30M`

#### Scenario: Estimate set by a client
- **WHEN** a client PUTs a VTODO with `ESTIMATED-DURATION:PT2H` on a task without an estimate
- **THEN** the task's estimate is 120 minutes, written as an operation with the CalDAV device id, and devices show it on the row and in the Day view after their next sync

#### Scenario: Client without the property
- **WHEN** a client that never sends `ESTIMATED-DURATION` edits the summary of a task with a 45-minute estimate
- **THEN** the task keeps its estimate, because absence is not removal

#### Scenario: Seconds rounded up
- **WHEN** a client sends `ESTIMATED-DURATION:PT20M30S`
- **THEN** the task's estimate is 21 minutes and the next fetch serves `PT21M`

#### Scenario: Invalid estimate
- **WHEN** a client sends `ESTIMATED-DURATION:P2W` or `ESTIMATED-DURATION:-PT1H` or `ESTIMATED-DURATION:soon`
- **THEN** the response is 403 with the `valid-calendar-data` precondition and no operation is written

#### Scenario: Concurrent estimate edits converge
- **WHEN** a calendar client sets `ESTIMATED-DURATION:PT1H` while a device offline sets the estimate to 30 minutes with a later timestamp, and the device syncs
- **THEN** every device, the app and the next CalDAV fetch show 30 minutes

### Requirement: Inbound date shapes
The server SHALL decide what an inbound VTODO does to `due` and `deadline` from the shape of its date properties alone, as follows, and SHALL never clear a date the shape does not name. "Duration" means `ESTIMATED-DURATION` or `DURATION`.

| Shape | `due` | `deadline` |
| --- | --- | --- |
| `DUE` only, task without a deadline | set from `DUE` | unchanged (none) |
| `DUE` only, task with a deadline | cleared | set from the date of `DUE` |
| `DTSTART` and `DUE`, equal | set from `DUE` | unchanged |
| `DTSTART` and `DUE`, different | set from `DTSTART` | set from the date of `DUE` |
| `DTSTART` and a duration, no `DUE` | set from `DTSTART` | unchanged |
| `DTSTART` alone, no `DUE`, no duration | unchanged | unchanged |
| neither `DTSTART` nor `DUE`, no duration | cleared | unchanged |

A `DTSTART` that sets nothing SHALL be kept as client data as before. The row "neither" is the only shape that clears the due date and SHALL NOT clear the deadline. The shapes SHALL be decided the same way on a create and on an update, and the resulting writes SHALL be ordinary operations that converge by last-writer-wins with devices that edit the same fields offline.

#### Scenario: Due date cleared on purpose
- **WHEN** a client removes the due date of a plain task and sends the VTODO back with no `DUE`, no `DTSTART` and no duration
- **THEN** the task has no due date and its deadline, if any, is unchanged

#### Scenario: Bare DTSTART leaves dates alone
- **WHEN** a client sends a VTODO with `DTSTART;VALUE=DATE:20261013` and nothing else about dates on a task due 2026-10-20 with the deadline 2026-10-24
- **THEN** the task is still due 2026-10-20 with the deadline 2026-10-24, and the `DTSTART` line is served back as client data

#### Scenario: Deferred task scheduled by a client
- **WHEN** a parked task (served with `X-OPENTODO-START:SOMEDAY`, no dates) is sent back by a client with `DTSTART:20261020T100000`, `ESTIMATED-DURATION:PT1H`, no `DUE` and the `X-OPENTODO-START` line unchanged
- **THEN** the task is due 2026-10-20 at 10:00 and stays parked, exactly as if the due date had been set through the API on a parked task

#### Scenario: Shape table on create
- **WHEN** a client creates a new VTODO with `DTSTART:20261020T140000` and `DURATION:PT30M` and no `DUE`
- **THEN** a task due 2026-10-20 at 14:00 is created with no deadline, and the response is 201

#### Scenario: Concurrent due edits converge
- **WHEN** a client sets the due date through the `DTSTART` + duration shape while a device moves the same task's deadline offline, and the device syncs
- **THEN** the task has the client's due date and the device's deadline on every device, because the shapes write only the fields they name

### Requirement: Alarms as reminders
The server SHALL serve each live reminder of a task (not deleted, not on a deleted task) as one `VALARM` with `ACTION:DISPLAY`, a `DESCRIPTION` equal to the task title, a `UID` and `X-WR-ALARMUID` derived from the reminder id (stable across fetches), and a `TRIGGER` as follows: a relative reminder as `TRIGGER;RELATED=END:<signed duration>` (the offset from the due time; `-PT30M` for 30 minutes before), a deadline reminder as `TRIGGER;RELATED=END:<signed duration>` with `X-OPENTODO-KIND:DEADLINE`, an absolute reminder as `TRIGGER;VALUE=DATE-TIME:<UTC instant>`. A reminder without a firing time (a relative reminder on a task without a due date) SHALL still be served with its relative trigger.

Inbound, each `VALARM` of a VTODO SHALL become a reminder: `ACTION:DISPLAY` (or no `ACTION`) with a relative `TRIGGER` becomes a relative reminder with that offset in minutes (`RELATED=END` and the default alike; `RELATED=START` on a VTODO served with a `DTSTART` that is the due date is the same offset, and on a VTODO whose `DTSTART` is not the due date it stays client data), one carrying `X-OPENTODO-KIND:DEADLINE` becomes a deadline reminder, and `TRIGGER;VALUE=DATE-TIME` becomes an absolute reminder at that instant. A `VALARM` whose `UID` or `X-WR-ALARMUID` matches a served reminder SHALL update that reminder; one without a match, or whose UID an earlier `VALARM` of the write already matched, SHALL be the oldest served reminder of the same kind and offset (an absolute one: the oldest reminder in the same minute, else the reminder closest to its instant within a minute, the oldest on a tie) that no other `VALARM` of the write matches or names, and otherwise SHALL create a reminder; a served reminder whose `VALARM` is absent from a VTODO that carries at least one `VALARM` or that was served with at least one SHALL be deleted (tombstoned). A VTODO from a client that never sent or received a `VALARM` SHALL leave the task's reminders alone. An inbound `VALARM` with `ACTION:AUDIO`, `ACTION:EMAIL`, `ACTION:PROCEDURE`, `REPEAT`, `DURATION`, a trigger that does not parse, a `RELATED=START` the rule above cannot place, or a `TRIGGER` beyond the reminder offset limit SHALL be kept as client data and SHALL create no reminder. At most 20 alarms per VTODO SHALL map; further ones stay client data.

Reminders written this way SHALL be ordinary reminder operations with the CalDAV device id, applied in the same batch as the task's other fields: a relative reminder gets its firing time computed from the task's due date in that batch (09:00 for a date-only due, in the user's last reported zone), a deadline reminder from the deadline, and the existing rules apply afterwards (recomputed when a device moves the due date, dismissed by the server when the task completes, the Trash rule). Delivered and dismissed times are never exchanged with the client. A reminder's ETag contribution: the resource's ETag SHALL change when any live reminder of the task is added, changed or deleted on any device.

#### Scenario: Reminder served as an alarm
- **WHEN** a task due 2026-10-13 at 09:30 with a reminder "30 minutes before" and an absolute reminder at 2026-10-12 18:00 UTC is fetched
- **THEN** the VTODO carries two VALARMs: one with `TRIGGER;RELATED=END:-PT30M` and one with `TRIGGER;VALUE=DATE-TIME:20261012T180000Z`, each with `ACTION:DISPLAY` and a UID that is the same on the next fetch

#### Scenario: Alarm from a client becomes a reminder
- **WHEN** a client PUTs a VTODO due 2026-10-13 at 09:30 with a VALARM `TRIGGER:-PT15M` and `ACTION:DISPLAY`
- **THEN** the task has a relative reminder with offset −15 firing at 09:15 on 2026-10-13 in the user's zone, the write is one batch with the CalDAV device id, the response is 201 or 204, and devices show the reminder in the task panel after their next sync

#### Scenario: Absolute alarm
- **WHEN** a client PUTs a VALARM with `TRIGGER;VALUE=DATE-TIME:20261011T073000Z` (the Apple Reminders fixture)
- **THEN** the task has an absolute reminder firing at that instant, and the next fetch serves the same trigger with the reminder's UID

#### Scenario: Alarm on a task without a due date
- **WHEN** a client PUTs a VTODO with no dates and a VALARM `TRIGGER:-PT1H`
- **THEN** a relative reminder with offset −60 and no firing time is created, it does not fire, and it is served back with `TRIGGER;RELATED=END:-PT1H`

#### Scenario: Deadline reminder round trip
- **WHEN** a task with the deadline 2026-11-06 and a reminder "1 day before the deadline" is fetched and sent back unchanged by a client
- **THEN** the served VALARM carries `TRIGGER;RELATED=END:-P1D` and `X-OPENTODO-KIND:DEADLINE`, and the write changes nothing because the alarm matches the reminder

#### Scenario: Alarm edited in the client
- **WHEN** a client changes a served alarm's trigger from `-PT30M` to `-PT1H`, keeping its UID
- **THEN** the same reminder's offset becomes −60 and its firing time moves one hour earlier on every device after sync; no second reminder is created

#### Scenario: Alarm sent back without its UID
- **WHEN** a client that does not keep alarm UIDs writes back a task with its served alarm `TRIGGER;RELATED=END:-PT15M` and no `UID` or `X-WR-ALARMUID`
- **THEN** the reminder keeps its id, its delivery and dismissal, no operation is written, and the next fetch serves the same UID

#### Scenario: Absolute alarms sent back without their UIDs
- **WHEN** a task has absolute reminders at 07:00:59 and 07:01:00 UTC, or at 07:00:30 and 07:01:30 UTC, and a client sends both alarms back without UIDs (and so without seconds), the later one first
- **THEN** each alarm keeps the reminder it was served from, both reminders keep their ids, and no operation is written

#### Scenario: One UID sent on two equal alarms
- **WHEN** a task has two reminders 15 minutes before the due time and a client sends both alarms back with the first reminder's UID
- **THEN** the second alarm is the second reminder, both keep their ids, and no operation is written

#### Scenario: Alarm changed without its UID
- **WHEN** a client that does not keep alarm UIDs changes a served alarm's trigger from `-PT15M` to `-PT30M`
- **THEN** the task has one reminder with offset −30 and the old one is deleted, as before

#### Scenario: Alarm removed in the client
- **WHEN** a client fetched a task with two served alarms and PUTs it back with one of them removed
- **THEN** the matching reminder is deleted (tombstoned) and the other is unchanged

#### Scenario: Client that knows nothing about alarms
- **WHEN** a client that never fetched or sent a VALARM for a task (a VTODO it created without alarms, before the task got a reminder from a device) edits the task's summary
- **THEN** the task's reminders are unchanged, because the client neither sent nor had received an alarm for the task

#### Scenario: Dismissal stays local
- **WHEN** a device dismisses a reminder that a calendar client sees as an alarm
- **THEN** the alarm is still served unchanged and the reminder keeps its dismissed time; nothing is written from the next CalDAV fetch

#### Scenario: Too many alarms
- **WHEN** a client PUTs a VTODO with 25 display alarms
- **THEN** the first 20 become reminders and the other five are kept as client data and served back unchanged

#### Scenario: Reminder change moves the ETag
- **WHEN** a device adds a reminder to a task a calendar client holds
- **THEN** the client's next sync-collection report lists the resource with a new ETag and the fetched VTODO carries the new VALARM

#### Scenario: Concurrent alarm edits converge
- **WHEN** a client changes an alarm's trigger while a device deletes the same reminder offline with a later timestamp, and the device syncs
- **THEN** every device shows the reminder deleted and the next CalDAV fetch carries no VALARM for it

#### Scenario: Unauthenticated alarm write
- **WHEN** a PUT with a VALARM arrives without valid app-password credentials
- **THEN** the response is 401 and no reminder is written

### Requirement: Real-client verification
The CalDAV documentation SHALL carry a verification table with one row per client (Apple Reminders on iOS and macOS, Thunderbird, DAVx⁵ with Tasks.org and jtx Board, Mitra) and one column per behaviour of this capability (due forms, deadline mapping, inbound date shapes, estimates, alarms both ways, recurrence completion, moves, deletion, incremental sync), each cell stating the client version, the date and the result or "not verified". A behaviour a client cannot support SHALL say so in its cell rather than be left blank.

#### Scenario: Table present
- **WHEN** a reader opens the CalDAV guide
- **THEN** they find the verification table with every client and every behaviour, and no cell is blank

#### Scenario: Unverified behaviour is honest
- **WHEN** a behaviour has not been exercised against a client
- **THEN** its cell says "not verified" with the date of the last attempt, and the guide does not claim it works there

### Requirement: Events become tasks
A VEVENT a client PUTs into a calendar SHALL be read as a task, not refused: its summary, description, alarms and categories map as a VTODO's do, its start is the due date (with the time when timed), a timed event's positive length up to one week is the estimate, a repeat rule maps as a VTODO's does, and a cancelled event is completed. The task SHALL be served back as a VTODO under the same name and UID. It converges like any CalDAV write.

#### Scenario: Timed event from a phone's calendar
- **WHEN** a client PUTs a VEVENT "Dentist" from 09:30 to 10:30 Europe/Berlin on 3 November with a 30-minute alarm into the Inbox calendar
- **THEN** the response is 201, a task "Dentist" is due on 3 November at 09:30 Europe/Berlin with a 60-minute estimate and one reminder, the next fetch of that resource returns a VTODO with the same UID and no VEVENT, and other devices show the task after their next sync

#### Scenario: All-day event
- **WHEN** a client PUTs an all-day VEVENT from 24 to 27 December
- **THEN** the task is due on 24 December without a time and without an estimate

#### Scenario: Event moved from another calendar
- **WHEN** a client moves an event from a calendar on another server into an OpenTodo calendar, which it does with a PUT there and a DELETE at the other server
- **THEN** the event exists as a task in that OpenTodo calendar and nothing is lost

#### Scenario: Recurring event
- **WHEN** a client PUTs a VEVENT that repeats every Monday
- **THEN** the task repeats every Monday; a rule the task grammar cannot express is kept as client data and the task is created without a repeat

#### Scenario: Journal still refused
- **WHEN** a client PUTs a VJOURNAL
- **THEN** the response is 403 with the supported-calendar-component precondition and no operation is written

### Requirement: Resource names are kept per account
A resource name or UID that a calendar app chose SHALL be kept for the account whose app chose it: other accounts that see the same task SHALL be served it as `<task id>.ics` with the task id as UID, and no account's app SHALL rename or remove another account's names. A VTODO whose UID is the id of a task the account cannot see SHALL be stored as a new task with a fresh id, keeping the app's UID and name for that account. A database upgraded from an earlier version SHALL keep each existing name for every account that can see its task. This is server state outside the op log; offline devices are unaffected and nothing needs to converge.

#### Scenario: Two members' apps
- **WHEN** bob's calendar app creates a task in a project shared with alice under the name `squat.ics`
- **THEN** alice's app lists that task as `<task id>.ics` with the task id as UID, and bob's app finds it under `squat.ics`

#### Scenario: UID of a task the account cannot see
- **WHEN** bob's app stores a VTODO whose UID is the id of alice's private task
- **THEN** a new task with a fresh id is created for bob, served to bob's app under its UID, and alice's task is unchanged

#### Scenario: Upgrade
- **WHEN** a server whose database holds a name for a task of a shared project starts on the new version
- **THEN** every member of the project keeps that name for the task, and names of unknown tasks are removed

### Requirement: Part of the day as a calendar property
A task with the part Morning or Afternoon SHALL be served with `X-OPENTODO-DAY-PART:MORNING` or `X-OPENTODO-DAY-PART:AFTERNOON`, omitted otherwise; Evening SHALL stay `X-OPENTODO-EVENING:TRUE` only. A client that sends `X-OPENTODO-DAY-PART` SHALL set the part as OpenSpec `day-parts` pairs it (the evening flag cleared), written as operations like every CalDAV write; an unknown value SHALL be ignored and kept in `ical_extra`. A client that sends only `X-OPENTODO-EVENING` SHALL change only the evening flag, and a client that never sends the property SHALL leave the part unchanged. The property SHALL never be stored in `ical_extra` when mapped.

#### Scenario: Morning task served
- **WHEN** a task set to Morning is fetched
- **THEN** the VTODO carries `X-OPENTODO-DAY-PART:MORNING` and no `X-OPENTODO-EVENING`

#### Scenario: Afternoon from a client
- **WHEN** a client PUTs a VTODO with `X-OPENTODO-DAY-PART:AFTERNOON` for an evening task
- **THEN** the task's part is Afternoon, its evening flag is cleared, and devices show it after their next sync

#### Scenario: Client without the property
- **WHEN** a client that never sends X- properties edits the summary of a Morning task
- **THEN** the task stays in Morning

### Requirement: Energy as a calendar property
A task's energy SHALL be served as `X-OPENTODO-ENERGY` with the value `DEEP`, `MEDIUM` or `LOW`, omitted when unset. A client that sends the property SHALL set the field (case ignored), written as an operation like every CalDAV write; a VTODO without it SHALL clear the energy only when the task was served with it. An invalid value SHALL be ignored and kept in `ical_extra`. The mapped property SHALL never be stored in `ical_extra`.

#### Scenario: Served
- **WHEN** a task with energy Deep is fetched over CalDAV
- **THEN** its VTODO carries `X-OPENTODO-ENERGY:DEEP`

#### Scenario: Set from a client
- **WHEN** a client PUTs a VTODO with `X-OPENTODO-ENERGY:low`
- **THEN** the task's energy is Low and devices show it after their next sync

#### Scenario: Invalid value
- **WHEN** a client PUTs `X-OPENTODO-ENERGY:HIGH`
- **THEN** the energy is unchanged and the line is kept in `ical_extra`

### Requirement: Split series in CalDAV
A piece of a split series (OpenSpec `recurring-tasks`, "Pieces of one lineage") SHALL be served as its own recurring VTODO with its own UID, its rule as RRULE, its current occurrence as DTSTART and DUE, and `RELATED-TO;RELTYPE=SIBLING` naming the previous piece's UID; the series it continues SHALL be served with the `UNTIL` of its rule. A client that ends a series and creates a new object for its own "this and future" edit SHALL be read as a rule change on the existing task and a new task, without a lineage link. Changes through CalDAV are written through the op log like every CalDAV write.

#### Scenario: Piece fetched by a client
- **WHEN** "Study" `every weekday` due 2026-10-12 at 18:00 was split from 2026-10-14 to 19:00 and a client syncs
- **THEN** the client receives the old object with `RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20261013` and a new object due 2026-10-14 at 19:00 with `RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR` and `RELATED-TO;RELTYPE=SIBLING` naming the old UID

#### Scenario: A client's own this-and-future edit
- **WHEN** a client rewrites a series' RRULE with an `UNTIL` and PUTs a new recurring object for the following dates
- **THEN** the existing task's rule gains that `until`, a new recurring task is created from the new object, and neither carries `split_from`

### Requirement: Multi-day flag as a calendar property
A task drawn as a span (OpenSpec `multi-day-tasks`) SHALL carry `X-OPENTODO-SPAN:TRUE` beside its `X-OPENTODO-START`; the property SHALL be omitted when `span` is false. A client that sends `X-OPENTODO-SPAN:TRUE` or `FALSE` SHALL set the field, written as an operation like every CalDAV write; an invalid value SHALL be ignored and kept in `ical_extra`. The property SHALL never be stored in `ical_extra` when mapped. DTSTART and DUE SHALL keep their meaning from the due and deadline mapping, so a client that does not read the property shows the task on its due day.

#### Scenario: Span served
- **WHEN** a task that is a span from 2026-11-03 to 2026-11-05 without a deadline is fetched
- **THEN** the VTODO carries `DUE;VALUE=DATE:20261105`, `X-OPENTODO-START:20261103` and `X-OPENTODO-SPAN:TRUE`, and no DTSTART

#### Scenario: Flag from a client
- **WHEN** a client PUTs a VTODO with `X-OPENTODO-START:20261103`, `DUE;VALUE=DATE:20261105` and `X-OPENTODO-SPAN:TRUE`
- **THEN** the task is a span from 3 to 5 November on every device after its next sync

#### Scenario: Invalid flag value
- **WHEN** a client PUTs `X-OPENTODO-SPAN:MAYBE`
- **THEN** the task's span is unchanged, the line is kept in `ical_extra`, and the response is 201 or 204 as for any accepted write

### Requirement: Time sector as a calendar property
A task's sector (OpenSpec `time-sectors`) SHALL be served as `X-OPENTODO-SECTOR` with the stored period, such as `2026-W44`, `2026-11` or `2026-Q4`, and SHALL be omitted when empty. A client that sends the property SHALL set the field through an operation like every CalDAV write; an invalid value SHALL be ignored and kept in `ical_extra`. A write without the property SHALL leave the sector unchanged. A VTODO that carries `DUE` and the property SHALL set both fields as sent.

#### Scenario: Sector served
- **WHEN** a task with the sector `2026-W45` and no due date is fetched
- **THEN** the VTODO carries `X-OPENTODO-SECTOR:2026-W45` and no DUE

#### Scenario: Set from a client
- **WHEN** a client PUTs a VTODO with `X-OPENTODO-SECTOR:2026-Q1`
- **THEN** the task's sector is `2026-Q1` and devices show it after their next sync

#### Scenario: Invalid value
- **WHEN** a client PUTs `X-OPENTODO-SECTOR:SOON`
- **THEN** the sector is unchanged, the line is kept in `ical_extra`, and the response is 201 or 204 as for any accepted write

#### Scenario: Client without the property
- **WHEN** a client that never sends X- properties edits the summary of a task with a sector
- **THEN** the task keeps its sector

### Requirement: App password scope
Each app password SHALL have a scope with the same shape and limits as a calendar sync connection's: `all` (the default, and the meaning of every app password created before scopes), `only` the chosen workspaces, projects and Inboxes, or everything `except` them. It SHALL be set when the password is created (`POST /api/v1/app-passwords` with an optional `scope`, and **Lists** in the New app password dialog) and changed with `PATCH /api/v1/app-passwords/{id}` (**Lists** in the password's menu), which SHALL need a recently confirmed session or an admin token like creation, SHALL be refused on the public demo, and SHALL take effect on the password's next request. `GET /api/v1/app-passwords` SHALL list it. A refused scope SHALL answer 400 `invalid_input`; a foreign, unknown or revoked password 404 `not_found`. The scope is server configuration, never an operation.

Under a scope, the endpoint SHALL behave as if the account had only the calendars in it: the calendar home SHALL list only them; any request on another calendar or its resources SHALL answer as for a calendar that does not exist (404; a PUT 409), so nothing outside the scope is read, changed, created or deleted. A VTODO whose UID names a task outside the scope SHALL create a new task in the calendar it is put into and SHALL never move or change the other task. Parents and blockers outside the scope SHALL not be served and SHALL be kept when the client writes the task. A task created through CalDAV lands in the calendar it was put into, which is inside the scope. MKCALENDAR SHALL create the project in the first chosen workspace of an `only` scope that chooses workspaces, otherwise in the default workspace, and SHALL be refused with 403 when the new project would be outside the scope.

A `sync-collection` report with a token SHALL report as removed (404) every task that is no longer in the calendar because its project, its workspace or its parent changed, so a task moved to a calendar outside the scope, or between workspace Inboxes, disappears from the client. A calendar that leaves the scope SHALL disappear from the home listing and answer 404.

#### Scenario: A phone for work
- **WHEN** a user with the workspaces Personal (project Garden) and Work (project Website) creates an app password with `{"mode":"only","workspaces":["<work id>"]}` and lists the calendar home with it
- **THEN** the listing holds "Work · Website" and "Work · Inbox" and neither "Garden" nor Personal's Inbox, and a PROPFIND, GET or DELETE on Garden answers 404 and a PUT into it 409

#### Scenario: Hidden task's UID
- **WHEN** that client PUTs into Website a VTODO whose UID is the id of a task in Garden
- **THEN** a new task is created in Website and the Garden task is unchanged

#### Scenario: Task moved out of the scope
- **WHEN** a task of Work's Inbox is moved to Garden in the app and the client sends `sync-collection` with its last token for Work's Inbox
- **THEN** the report lists the task's resource with status 404

#### Scenario: New list from the client
- **WHEN** that client sends MKCALENDAR for a new list
- **THEN** a project is created in Work and appears in the listing

#### Scenario: Scope changed
- **WHEN** the user changes the password's scope to "All except Website"
- **THEN** the next listing holds Garden and both Inboxes, and requests on Website answer 404

#### Scenario: Invalid scope
- **WHEN** a user PATCHes an app password with a scope of mode `some`
- **THEN** the response is a 400 `invalid_input` error and the scope is unchanged

#### Scenario: Unauthenticated
- **WHEN** `PATCH /api/v1/app-passwords/{id}` is sent without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Event mode of an app password
An app password SHALL be created to show tasks as to-dos (the default) or as events, and the choice SHALL be shown in the app password list. In event mode, its calendars SHALL be served as event calendars (`supported-calendar-component-set` VEVENT) holding one event per open task with a due date in its calendar, written as Calendar sync writes it: a timed task for its estimate (30 minutes without one), a date-only task all-day, a multi-day task as one all-day event over its days, the notes as the description, the task's page as the URL, a recurring task as its next occurrence. Moving, resizing or renaming an event SHALL change the task's due, start, estimate or title; deleting an event SHALL clear the task's due date and never delete the task; a new event SHALL become a task. Writes go through operations with device `caldav:<app-password-id>`, and the password's scope applies.

#### Scenario: A multi-day task in Apple Calendar
- **WHEN** a person adds a CalDAV account with an event-mode app password and has a task from 3 to 5 November in the project Trip
- **THEN** the calendar Trip shows one all-day event from 3 to 5 November, not a reminder

#### Scenario: Moving the event
- **WHEN** the person drags a timed task's event from 09:00 to 11:00
- **THEN** the task is due at 11:00 and other devices show it after their next sync

#### Scenario: Deleting the event
- **WHEN** the person deletes the event
- **THEN** the task stays, without a due date

#### Scenario: To-do mode unchanged
- **WHEN** an app password created without a choice is used
- **THEN** its calendars hold VTODOs as before

### Requirement: Push to calendar apps
The owner SHALL be able to turn on push to calendar apps (WebDAV-Push, draft-bitfire-webdav-push) with a switch under CalDAV in Settings, off by default, with an optional `OPENTODO_CALDAV_PUSH` override. Only the owner SHALL change it; every signed-in user SHALL be able to read it. While it and CalDAV are on, every `/dav/` resource SHALL list `webdav-push` in its `DAV` header, and the calendar home and each calendar inside the app password's scope SHALL answer PROPFIND with `transports` holding the server's VAPID public key, a `topic` that is stable for that calendar and reveals nothing about it, and `supported-triggers` with `content-update` at depth 1. While it is off, none of these SHALL appear and a registration SHALL be refused with 403 `push-not-available`. The setting is server configuration, never an operation.

#### Scenario: Advertised while on
- **WHEN** the owner has turned on CalDAV and push to calendar apps, and DAVx⁵ sends PROPFIND for `transports`, `topic` and `supported-triggers` on a calendar
- **THEN** the response holds the VAPID public key, a topic, and `content-update` with depth 1, and `OPTIONS` lists `webdav-push` in `DAV`

#### Scenario: Off by default
- **WHEN** CalDAV is on and push was never turned on
- **THEN** no resource lists `webdav-push` or the three properties, and a `push-register` POST answers 403 `push-not-available`

#### Scenario: Member cannot turn it on
- **WHEN** a member calls the route that changes the push setting
- **THEN** the response is a 403 `forbidden` error and the setting is unchanged

### Requirement: Push subscriptions
A CalDAV client authenticated with an app password SHALL register a subscription by sending `POST` with a `push-register` body to a calendar or the calendar home in the password's scope: one Web Push subscription (an absolute `https` push resource the server's outbound policy accepts, `aes128gcm`, a P-256 public key and an auth secret), a trigger with `content-update`, and an optional expiry. The server SHALL answer 201 with a `Location` registration URL for a new subscription, 204 with the same `Location` when the same user registers the same push resource on the same collection again (renewing it), and an `Expires` header with the expiry it chose, between 3 and 7 days from now (7 days when none was asked). A subscription SHALL end when it expires, when `DELETE` is sent to its registration URL with the app password that registered it, when its app password is revoked, when the account is deactivated or deleted, when the user signs out everywhere, when the push service answers 404 or 410, or after repeated failures over at least 3 days. A user SHALL have at most 20 live subscriptions. Subscriptions are server configuration, never operations, and are left out of the user's export like app passwords.

#### Scenario: DAVx⁵ subscribes
- **WHEN** DAVx⁵ posts a `push-register` with a UnifiedPush endpoint to the calendar "Garden" with an app password
- **THEN** the response is 201 with a `Location` under `/dav/push/` and an `Expires` 7 days ahead, and posting it again a day later answers 204 with the same `Location` and a new `Expires`

#### Scenario: Authentication required
- **WHEN** a `push-register` POST or a `DELETE` on a registration URL arrives without valid app password credentials
- **THEN** the response is 401 and nothing is stored or removed

#### Scenario: Invalid subscription
- **WHEN** the push resource is `http://` or a private address the owner did not allow, or the public key does not decode to a P-256 point, or no trigger has `content-update`
- **THEN** the response is 403 with `invalid-subscription` (or `no-supported-trigger` for the trigger) and nothing is stored

#### Scenario: Another user's registration
- **WHEN** a user sends `DELETE` to a registration URL that belongs to another user
- **THEN** the response is 404 and the subscription is unchanged

#### Scenario: Outside the scope
- **WHEN** an app password scoped to the workspace Work posts a `push-register` to Personal's calendar
- **THEN** the response is 404, as for every request on a calendar outside the scope

### Requirement: Push messages
When the content of a subscribed calendar changes (a task in it is added, changed, completed, deleted, purged, or moved in or out, from any device, including changes made offline that reach the server later), the server SHALL send each live subscription to that calendar, and each subscription to the calendar home, one Web Push message within about a minute: a `push-message` holding the calendar's topic and its new sync token, encrypted with aes128gcm (RFC 8291) and signed with the server's VAPID key (RFC 8292), naming no task, project or person. Changes close together SHALL be merged into one message, and one subscription SHALL get at most one message per 30 seconds. A CalDAV write carrying `Push-Dont-Notify` SHALL not notify the listed registrations of the app password that wrote (all of that password's own for `*`) about that write's own changes; a change made before the write SHALL still be sent, and registrations of other app passwords or other users SHALL be ignored. Sending SHALL stay within time limits, so push resources that answer slowly or never cannot hold back other accounts or the server's other jobs: accounts are served several at once, one account's sends in one run stop after a bounded time, and the whole run after a bounded time; what is left is sent on the next run. The sync token in a message SHALL be one a `sync-collection` report accepts, so the client converges with every other device by syncing as it does today. No message SHALL be sent to an expired subscription, while the switch is off, or on the public demo.

#### Scenario: A change in the web app wakes the phone
- **WHEN** DAVx⁵ is subscribed to "Garden" and the user adds a task to Garden in the web app
- **THEN** within about a minute the push resource receives one encrypted message with Garden's topic and a sync token whose `sync-collection` report lists the new task

#### Scenario: The writer is not woken by its own change
- **WHEN** DAVx⁵ uploads a task to Garden with `Push-Dont-Notify` naming its own registration URL
- **THEN** that subscription gets no message for the upload, and a subscription of the same user on another device still gets one

#### Scenario: A narrowly scoped password cannot silence other devices
- **WHEN** a password scoped to one calendar writes with `Push-Dont-Notify: *` while the user's tablet, with another password, is subscribed to the same calendar
- **THEN** the tablet still gets a message for the write

#### Scenario: A push resource that never answers
- **WHEN** one account has 20 subscriptions whose push resources accept the connection and never answer, and that account and others change tasks
- **THEN** the run ends within its time limit, other accounts' subscriptions get their messages, and reminders are delivered on time

#### Scenario: A gone subscription
- **WHEN** the push service answers 410 to a message
- **THEN** the subscription is removed and gets no further message

#### Scenario: Many changes at once
- **WHEN** 200 tasks of a subscribed calendar change in one import
- **THEN** the subscription gets one message, not 200

### Requirement: Cancelled tasks
A task closed as won't do (`completed_at` set and `skipped` true) SHALL be served with `STATUS:CANCELLED` and its `COMPLETED` time, and without `PERCENT-COMPLETE`. A VTODO or VEVENT sent with `STATUS:CANCELLED` SHALL close the task as won't do (at its `COMPLETED` time when sent, else now); one sent with `STATUS:COMPLETED` SHALL close it as done, clearing the mark; one sent open SHALL reopen it and clear the mark. On a recurring task, `STATUS:CANCELLED` on the series SHALL skip its current occurrence, recording it as skipped. The write becomes ordinary operations, so it converges like any CalDAV write and reaches offline devices on their next sync; it needs the same app password and refuses the same malformed objects as any CalDAV write.

#### Scenario: Served as cancelled
- **WHEN** a client fetches a task marked Won't do in the app
- **THEN** its VTODO carries `STATUS:CANCELLED`

#### Scenario: Cancelled by a client
- **WHEN** a client sends an open task back with `STATUS:CANCELLED`
- **THEN** the task is closed as won't do and the app shows it faint among completed tasks

#### Scenario: From cancelled to completed
- **WHEN** a client sends a won't-do task back with `STATUS:COMPLETED`
- **THEN** the task stays closed and is no longer marked skipped

#### Scenario: Without a password
- **WHEN** a client sends `STATUS:CANCELLED` without valid credentials
- **THEN** the server answers 401 and nothing changes

### Requirement: App passwords for contacts
`POST /api/v1/app-passwords` with `"contacts": true` SHALL create an app password that reaches the user's people as an address book and no calendar; with a scope or `events` it SHALL be refused with 400 `invalid_input`. Every other app password SHALL reach no person. The kind SHALL be fixed for the password's life, and its lists SHALL not be changeable.

#### Scenario: Each its own half
- **WHEN** a contacts password requests a calendar, or a calendar password a person
- **THEN** the response is 404

#### Scenario: An older server
- **WHEN** a binary from before contacts passwords reads one
- **THEN** it shows no list to it

#### Scenario: Without a session
- **WHEN** a contacts password is created without credentials
- **THEN** the response is a 401 `unauthorized` error
