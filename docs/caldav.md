---
title: Calendar apps (CalDAV)
summary: Turn on CalDAV, create app passwords and connect Apple Reminders, Thunderbird or Android apps.
audience: admin
specs: [caldav-sync]
screens: []
order: 45
---
# Calendar apps (CalDAV)

OpenTodo can act as a CalDAV server for tasks, so Apple Reminders, Thunderbird, Nextcloud Tasks (through DAVx⁵) and other CalDAV clients become one more synced device. Each project is a task list (a calendar collection of VTODO resources), and the Inbox is its own list. Edits made in a calendar app are ordinary operations in the op log, so they converge with every other device under the usual rules: no "pick a version" dialogs.

Implemented by the OpenSpec change `caldav`. The endpoint lives under `/dav/` and needs no extra service, port or dependency.

Google Calendar and Outlook show events, not to-dos, so they never show what this endpoint serves. To get tasks into the calendar you use, with changes coming back, use [calendar sync](calendar-sync.md): there OpenTodo is the client of your iCloud, Fastmail, Nextcloud, Google or Microsoft account and writes tasks as events.

## Turn it on

CalDAV is **off by default**: until the owner enables it, every path under `/dav/` and `/.well-known/caldav` answers 404 without asking for credentials.

1. As the owner, open **Settings → Integrations → Calendars → CalDAV apps (CalDAV)** and switch on *Allow calendar apps to sync with this server*. The section shows **On** or **Off** beside it; members see the same status without the switch. It takes effect immediately, no restart.
2. Deployments managed as code can set `OPENTODO_CALDAV=true` instead: it presets the toggle on the **first start only**; afterwards the Settings toggle decides.

Use HTTPS. Calendar apps send the app password with every request (HTTP Basic); on plain `http://` it travels unencrypted. Settings warns when the server address is not https. Set `OPENTODO_BASE_URL` to your public https URL so Settings shows the right address.

## Create an app password

Calendar apps sign in with **your account email and an app password**, never your account password, an API token or a single sign-on login (all of those are refused at `/dav/`). App passwords work only for CalDAV: they cannot call the REST API or change the account.

In **Settings → Integrations → Calendars → CalDAV apps** choose **New app password**, enter a name (for example "iPhone") and choose **Create app password**. The password (`otap_…`) is shown **once** in the same dialog; use **Copy** and paste it into the calendar app. Create one per device so you can revoke a lost phone without touching the others. The list shows when each was created and last used. To revoke one, open its **⋯** menu and choose **Revoke**, then confirm. Revoking takes effect on the next request. Deactivating an account revokes its app passwords; deleting it removes them.

### Choose which lists an app password syncs

An app password syncs every list by default. To keep work lists off a personal phone (or the other way round), choose **Lists** in the new app password dialog, or **Lists** in an existing password's **⋯** menu, and pick **Only these** or **All except these**, then the workspaces, projects and Inboxes. A workspace stands for all its projects and its Inbox; a project for itself and its sub-projects; an Inbox for the tasks without a project in that workspace.

The calendar app sees only the lists in the choice: the others are not listed, and asking for them answers as for a list that does not exist, so nothing in them is read or changed. After a change, the calendar app drops the lists that left the choice and picks up the new ones on its next sync. A list the calendar app creates goes into the first chosen workspace; with only projects chosen, creating a list is refused. A task moved to a list outside the choice disappears from the calendar app at its next sync.

### Tasks as events in your calendar

By default the lists are to-do lists, which Apple's Calendar and most calendar apps show in a reminders list, where a multi-day task is a single tick-off. To see your dated tasks in the calendar itself, choose **Show tasks as: Events** when you create the app password (it stays that way; create another password to change it). The same lists, one per project and the Inbox, are then calendars of events, written the way [Calendar sync](calendar-sync.md#what-syncs) writes them:

- an open task with a due date is an event: a timed task lasts its estimate (30 minutes without one), a date-only task is all-day, and a multi-day task is one all-day event over its days;
- the notes are the event's description and the event links to the task;
- a repeating task is its next occurrence; tasks without a date and completed tasks are not shown.

Moving or resizing an event moves the task (its date, time, start and estimate), renaming it renames the task, and editing the description edits the notes. Labels, priority, reminders and the repeat rule are not in the event, so an edit never changes them. Deleting an event removes the task's date and keeps the task. A new event in one of the calendars becomes a task. Ticking tasks off happens in OpenTodo or in a to-do app, since events cannot be completed.

Accounts with two-factor authentication or in SSO-only mode use app passwords like everyone else: creating one requires a recent sign-in (the same step-up check as API tokens). Failed sign-ins are limited to 10 a minute per address; after that the endpoint answers 429 for a minute.

### Contacts

People in the phone's contacts use the same address and switch with a password of their own: [Sync with your phone](people.md#sync-with-your-phone).

## Client setup

The server address is `https://<your server>/dav/` (Settings shows it with a copy button). The user name is your account email.

### Apple Reminders (iPhone, iPad, Mac)

- iOS / iPadOS: **Settings → Apps → Calendar → Calendar Accounts → Add Account → Other → Add CalDAV Account** (on older versions: Settings → Calendar → Accounts). Server: your server's host name (or the full address above), user name: your email, password: the app password. Under *Advanced settings* make sure SSL is on.
- macOS: **System Settings → Internet Accounts → Add Account → Add Other Account → CalDAV Account**, account type *Manual*, then the same values.
- Turn on **Reminders** for the account. Your projects appear as lists; new lists created in Reminders become projects.
- Create new items in **Reminders**, not Calendar. An event you save or move into the OpenTodo account in Calendar becomes a task: due at the event's start, with its length as the estimate, its alarms as reminders and its repeat rule where OpenTodo can express it. After the next sync it shows in Reminders and OpenTodo instead of Calendar. Nothing is lost; the server just serves tasks, never events.
- Subtasks show as reminders of their own: Apple Reminders nests reminders only in iCloud lists. The server still serves each subtask's parent (`RELATED-TO`), so apps that nest tasks show the hierarchy.

### Thunderbird

**New Calendar → On the Network**, user name: your email, location: the server address. Thunderbird discovers the lists; tick the ones to show and enter the app password when asked. Tasks appear in the Tasks tab. A task with a due time shows a Start equal to its Due: to move it, drag it or change Start (Due follows); changing only Due gives the task a deadline on that day.

### Android: Nextcloud Tasks, Tasks.org, jtx Board (DAVx⁵)

In DAVx⁵ add an account with **Login with URL and user name**: base URL is the server address, then your email and the app password. Enable the task lists in the account's CalDAV tab and pick the tasks app DAVx⁵ should sync with.

### Nextcloud

The Nextcloud Tasks web app only shows calendars stored in Nextcloud itself. Use DAVx⁵ on Android, or any desktop client above, to reach OpenTodo directly.

## What maps to what

| VTODO property | OpenTodo field | Notes |
| --- | --- | --- |
| `UID` | task id | A UID that is not a usable id (longer than 64 characters, unusual characters) is kept next to a generated id; the client always sees its own UID and resource name. |
| `SUMMARY` | title | |
| `DESCRIPTION` | description | The note's Markdown text. A change from a calendar app is folded into the rich-text note by the next app that opens it. |
| `DUE;VALUE=DATE` | due date without time | |
| `DUE` (floating) | due date and time | `DUE:20261011T093000` shows 09:30 in every time zone. |
| `DUE;TZID=…` or `DUE:…Z` | due fixed to a time zone | Read: IANA zones and vendor paths ending in one (`/mozilla.org/…/Europe/Berlin`); an unknown zone (Windows names) falls back to the floating wall time; seconds are dropped. Served: a task that does not repeat as its moment in UTC (09:00 in Berlin in July is `DUE:20260710T070000Z`), which every app shows at the right local time without a zone definition; a repeating task with its `TZID`, so its occurrences follow daylight saving time, and a `VTIMEZONE` before the task in the standard form (yearly rules, as Apple and Thunderbird write it). A UTC time sent back for a task fixed to another zone is read in that zone: the same moment changes nothing, another one moves the task and keeps its zone. A UTC time on any other task becomes zone `UTC`. |
| `DUE;VALUE=DATE` with a deadline | [deadline](tasks-and-projects.md#deadlines) | A task with a deadline is served with `DUE` = the deadline (always a date: a deadline has no time) and, when it also has a due date, `DTSTART` = the due date in the forms above. A deadline before the due date (or on the day of a due time) is not served, since `DUE` would come before `DTSTART`: the task is served with `DTSTART` equal to `DUE`, the due date, and keeps its deadline. A `DUE` alone sent back for such a task changes the deadline. |
| `DTSTART` with a different `DUE` | due date, and deadline from `DUE` | A client that sends both dates sets the due date from `DTSTART` and the deadline from the day of `DUE` (a time on `DUE` is dropped, and the task is served back with `DUE;VALUE=DATE`). Equal `DTSTART` and `DUE` set the due date only. See [Scheduled times and estimates](#scheduled-times-and-estimates) for every shape. |
| `DTSTART` with a duration, no `DUE` | due date and time | A client that schedules a task as a start and a length (`ESTIMATED-DURATION` or `DURATION`) sets the due date from `DTSTART`; the deadline is kept. |
| `ESTIMATED-DURATION` | duration estimate | Served in hours and minutes (`PT1H30M`). A client that never sends it leaves the estimate alone. At most one week; a longer, zero or negative value is refused with 403. |
| `VALARM` | reminders | See [Alarms and reminders](#alarms-and-reminders). |
| `X-OPENTODO-START` | [start date or Someday](tasks-and-projects.md#when-a-task-starts) | `SOMEDAY` or a date `YYYYMMDD`; iCalendar has no property for a deferral. A client that drops the property leaves the task as it is; an unknown value is kept as client data. |
| `X-OPENTODO-EVENING` | This Evening | `TRUE` when set, absent otherwise. |
| `X-OPENTODO-SPAN` | multi-day task (drawn from its start date to its due date) | `TRUE` when set, beside `X-OPENTODO-START`, absent otherwise. A client that sends `TRUE` or `FALSE` sets the flag; a client that drops the property leaves it as it is; another value is kept as client data and changes nothing. `DTSTART` and `DUE` keep their meaning above, so a client that does not read the property (every generic one) shows the task on its due day only. |
| `X-OPENTODO-DAY-PART` | [part of the day](day-parts.md) | `MORNING` or `AFTERNOON`, absent otherwise; Evening is only `X-OPENTODO-EVENING`. A client that sends it sets the part and clears This Evening (`X-OPENTODO-EVENING:TRUE` beside it wins). A client that drops it leaves the part as it is; an unknown value is kept as client data. |
| `X-OPENTODO-SECTOR` | [time sector](time-sectors.md) | The period as stored (`2026-W45`, `2026-11`, `2026-Q4`), absent when none. A client that sends a valid period sets the sector; a task sent back without the property keeps its sector. Another value is kept as client data and changes nothing. A VTODO with `DUE` and the property sets both as sent |
| `X-OPENTODO-ENERGY` | [energy](method/set-up.md#energy-levels) | `DEEP`, `MEDIUM`, `LOW` or `MINIMAL`, absent when none. A client that sends it sets the energy (any letter case); a task sent back without it loses the energy it was served with. An unknown value is kept as client data and changes nothing. |
| `PRIORITY` | priority | Out: 1→1, 2→5, 3→9, 4→none. In: 1–4→1, 5→2, 6–9→3, 0 or absent→4. |
| `STATUS`, `COMPLETED`, `PERCENT-COMPLETE` | completed time, Won't do | `COMPLETED` sets it, `CANCELLED` closes the task as Won't do (on a repeating task: skips this occurrence), `NEEDS-ACTION` reopens. A Won't do task is served as `CANCELLED`. `IN-PROCESS` and a partial `PERCENT-COMPLETE` are kept as client data. Completed tasks stay listed. |
| `CATEGORIES` | labels | By name, case-insensitive; an unknown name creates a label. Labels of other members on a shared task are kept. |
| `RELATED-TO` (parent) | parent task | Typed `RELTYPE=PARENT` or untyped, naming a task of the same list. Sibling and child relations are kept as client data. A parent not uploaded yet is kept until it exists. A parent in another list is kept as client data and served back, and the task keeps its parent: a subtask lives in its parent's project. An open [occurrence record](recurrence.md#one-occurrence-alone) is served with `RELATED-TO;RELTYPE=SIBLING` naming its series. |
| `EXDATE` | exception dates of a recurring task | Served as one `EXDATE` with every exception date from the current occurrence on. A date a client adds skips that occurrence; a date it takes out turns a skipped occurrence back into an open one. Beside an `RRULE` the grammar cannot express, kept as client data. |
| `RELATED-TO;RELTYPE=DEPENDS-ON` | [Blocked by](tasks-and-projects.md#wait-for-another-task) | One line per blocker in the same calendar. A UID that is not in the calendar (yet) is kept as client data. Blockers in other projects of the same sharing are kept when a client sends the task back. A change that would make tasks wait for each other is refused with 403. |
| `RRULE` | recurrence | See below. |
| `CREATED` | creation time | Used when a task is created. |
| `URL` | [origin](import.md#origins) | A web address or a [link to another app](app-links.md) becomes the task's origin when it has none, so the row and the task page show it and open it; a later `URL` updates it. An origin from anywhere else is kept. The line is also kept as client data and served back unchanged. |
| `DTSTAMP`, `LAST-MODIFIED` | | Derived from the newest change to the task. `SEQUENCE` is ignored. |
| everything else | `ical_extra` | Alarms the reminder model cannot express (sound or email alarms, repeating alarms, more than 20), `X-` properties, `GEO`, `CLASS`, `DURATION`, a `DTSTART` that sets nothing, unsupported `RRULE`s… are stored verbatim in the task's opaque `ical_extra` field and returned unchanged, so a client never loses them when another device edits the task. The same properties sent back in another order, or a kept alarm sent back under a new `UID`, change nothing. |

Fields without a VTODO counterpart (project section, assignee, position, comments) are left untouched by CalDAV writes. A task moved to another list loses its section, as in the app.

### Scheduled times and estimates

What a VTODO does to the due date and the deadline depends only on which date properties it carries. A date the shape does not name is never cleared:

| The client sends | Due date | Deadline |
| --- | --- | --- |
| `DUE` only, task without a deadline | from `DUE` | none |
| `DUE` only, task with a deadline | cleared | from the day of `DUE` |
| `DTSTART` and `DUE`, equal | from `DUE` | unchanged |
| `DTSTART` and `DUE`, different, task without a deadline and `DUE` exactly its current due | from `DTSTART` (a move; the `DUE` is the one the client was served) | unchanged |
| `DTSTART` and `DUE`, different | from `DTSTART` | from the day of `DUE` |
| `DTSTART` and a duration, no `DUE` | from `DTSTART` | unchanged |
| `DTSTART` alone | unchanged (`DTSTART` kept as client data) | unchanged |
| neither, no duration | cleared | unchanged |

So a scheduling client such as Mitra, which writes `DTSTART` and `ESTIMATED-DURATION` without `DUE`, moves a task with a deadline or a repeat rule without erasing either. A task with a due **time** is served with `DTSTART` equal to `DUE`, so such clients show it as scheduled; when they move it and send the old `DUE` back unchanged, the task moves and gains no deadline. To give a task a deadline from a calendar app, change `DUE` (to another day than the start), or set the deadline in OpenTodo.

### Recurrence

Rules that the [recurrence grammar](recurrence.md) can express map both ways: `FREQ=DAILY/WEEKLY/MONTHLY/YEARLY` with `INTERVAL`, weekday lists (`FREQ=WEEKLY;INTERVAL=2;BYDAY=SA` is `every 2 weeks on saturday`, or `every 2 weeks` when the task's `DTSTART` or `DUE` is a Saturday), `BYMONTHDAY` (including `-1`, also with `INTERVAL`: `FREQ=MONTHLY;INTERVAL=6;BYMONTHDAY=-1` is `every 6 months on the last day`; and a list of days such as `BYMONTHDAY=1,15`, which is `every 1st, 15th`), `BYDAY=2TU` / `-1FR`, the 1st to 4th or last weekday of the month (`BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1` … `4` or `-1`), both also with `INTERVAL` (`FREQ=MONTHLY;INTERVAL=6;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1` is `every 6 months on the last weekday`), `UNTIL` and `COUNT`. A recurring task is served with `DTSTART` equal to its due date, like any task with a due time. A `for N times` rule is served with `UNTIL` set to the date of its last remaining occurrence instead of `COUNT`, because `DTSTART` is the current occurrence and not the first; that `RRULE` sent back leaves the rule as it was. A completion-relative rule (`every 3 days after completion`) is served as its plain interval and kept as is when the client sends the same `RRULE` back.

Completing a recurring task in a calendar app does what completing it in OpenTodo does: an occurrence record is added to Completed and the task moves to its next due date. Apple Reminders and DAVx⁵ apps that advance the due date themselves keep working: their edit is applied as an ordinary due-date change. Thunderbird's task list completes one occurrence as an override (`RECURRENCE-ID` with `STATUS:COMPLETED`); an override of the current occurrence completes it the same way. todoman finishes the task without its rule and creates the next occurrence as a new task, so that task carries on the series under a new id.

### One occurrence alone

The exceptions of a repeating task ([one occurrence alone](recurrence.md#one-occurrence-alone)) travel as iCalendar's: the series is served with one `EXDATE` listing every date from its current occurrence on that has an occurrence record (in the form of its `DTSTART`), and each moved or edited occurrence that is still open is its own VTODO, without `RRULE`, linked to the series by `RELATED-TO;RELTYPE=SIBLING`. A client that changes one occurrence sends an override (a VTODO with `RECURRENCE-ID`) beside the series:

- `STATUS:COMPLETED` (or a `COMPLETED` time): that occurrence is completed. On the current date the series moves on as when you complete it; on a later date the series keeps its date.
- `STATUS:CANCELLED`, or the date added to `EXDATE`: that occurrence is skipped.
- A changed `DUE` or `DTSTART`, `SUMMARY` or `PRIORITY`: that occurrence is moved or edited alone.
- A date that is not an occurrence of the series, or is before its current one, changes nothing.

Overrides are never stored: the next fetch serves the series with the `EXDATE` and the occurrence as its own object, so a client may show both for a moment until it refetches.

### This and following

A repeating task changed from one date on ([This and following](recurrence.md#this-and-following)) is served as two repeating VTODOs: the task with the `UNTIL` of the day before that date (`RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20261013`), and the task that continues it as its own object, with its own UID, its rule as `RRULE`, its current occurrence as `DTSTART` and `DUE`, and `RELATED-TO;RELTYPE=SIBLING` naming the task it continues. Each one ends the day before the next one starts, even before an app has written that `UNTIL` into its rule. A calendar app's own "this and future" edit (it ends the series with an `UNTIL` and creates a new object for the following dates) is read as what it is: the task's rule gains that `until`, and the new object becomes a new repeating task, not linked to the first one.

An `RRULE` the grammar cannot express (hourly rules, `BYHOUR`, several ordinals…) is kept in `ical_extra`: the calendar app keeps repeating the task, OpenTodo shows it as a plain task.

### Alarms and reminders

OpenTodo reminders are served as display alarms, one `VALARM` per reminder, with a `UID` (and Apple's `X-WR-ALARMUID`) that stays the same across fetches:

- "30 minutes before" → `TRIGGER;RELATED=END:-PT30M`. On a task with a deadline, where `DUE` is the deadline, it is `RELATED=START` (the due date) with `X-OPENTODO-KIND:RELATIVE`.
- A deadline reminder → `TRIGGER;RELATED=END:-P1D` with `X-OPENTODO-KIND:DEADLINE`.
- A reminder at a time → `TRIGGER;VALUE=DATE-TIME:20261012T180000Z`.

A display alarm a calendar app adds becomes a reminder: a relative trigger counts from the due date (from the deadline on a task that has one), a date-time trigger fires at that instant. Changing an alarm in the app changes the same reminder, and an alarm sent back without its `UID` but with the trigger of one of the task's reminders is that reminder, so saving an unchanged task writes nothing; removing it deletes the reminder, but only when the app had seen the task's alarms (it sent one back, or echoed the `X-OPENTODO-ALARMS` count the server adds), so an app that never shows alarms cannot delete reminders by accident. Reminders written by a calendar app follow every reminder rule: they move with the due date, are dismissed when the task is completed and show "a calendar app (CalDAV)" in the history.

Kept as client data, never a reminder: sound, email and procedure alarms, `REPEAT`/`DURATION` snooze patterns, a `RELATED=START` alarm on a task with no start, an offset beyond one year, any alarm past the 20th, and location alarms (`PROXIMITY:ARRIVE` or `DEPART`, such as Apple Reminders' "When I arrive", whatever their placeholder trigger).

[Location reminders](location-reminders.md) are not served as alarms, so a calendar app never sees them and saving the task there never deletes them. Delivered and dismissed state is not exchanged: dismissing a reminder in OpenTodo leaves the calendar app's alarm as it is.

Upgrading from a server without this mapping: alarms set earlier in a calendar app stay client data until the app saves the task again; from then on they are reminders.

## Lists, sharing and deletion

- **Discovery**: `/.well-known/caldav` redirects to `/dav/` with the server's full address (`OPENTODO_BASE_URL`, or the address the client used, behind a trusted proxy the forwarded one); a `PROPFIND` on the host root or on `/principals/…` is redirected the same way and an `OPTIONS` on the root reports the DAV capabilities, which is what Apple's clients need when they probe the root. The principal is `/dav/principals/<user id>/`, the calendar home `/dav/calendars/<user id>/`, the Inbox `…/inbox/` and each project `…/<project id>/`. Every other [workspace](workspaces.md) has its own Inbox at `…/inbox-<workspace id>/`, and outside the default workspace a list's name starts with the workspace's ("Work · Website", "Work · Inbox"). The Inbox is named in your language, the same word as in the app ("Eingang" in German): the language chosen in **Settings**, else the one your calendar app asks for, else English. Project lists keep the names you gave them. Moving a project to another workspace renames its list; the path stays. Archived and deleted projects are not listed. Another account's paths answer 404.
- **Shared projects** appear for every member. Viewers get a read-only list (writes answer 403); editors may add, change and delete tasks; renaming or recolouring needs admin or owner, deleting the list needs the owner.
- **Creating a list** in the app (MKCALENDAR, or the extended MKCOL that iOS Reminders and Planify send) creates a project with that name and colour. Renaming or recolouring it (PROPPATCH) renames or recolours the project.
- **Deleting a list** moves the project to the Trash and its open tasks to the Inbox (for a shared project as copies, since a task never changes sharing scope). The Inbox cannot be deleted or renamed (403).
- **Deleting a task** moves it to the Trash: it disappears from every device and stays in the export until it is purged. Purged tasks disappear from calendar apps on their next sync. When a calendar app created a task under its own resource name or UID, the server remembers that name for that account (`caldav_resources`; other accounts that see the task get `<task id>.ics`, and a UID that is the id of a task the account cannot see gets a fresh id); purging the task, purging its project, emptying the Trash or the Trash retention job removes the name in the same transaction, so nothing is left behind for tasks that no longer exist.
- **Moving a task between lists** changes its project, and its subtasks move with it at every depth, as in the app. Moving into a list that is shared differently creates copies there (the task and its subtasks, keeping the UIDs the calendar app knows) and moves the originals to the Trash, as the app does.

## Sync and conflicts

- Every change from a calendar app is applied with server time under the device id `caldav:<app password id>`, one operation per property that actually changed. The task history shows such changes as "a calendar app (CalDAV)".
- **ETags** change whenever anything the client sees changes, on any device. A write with a stale `If-Match` is refused with 412 and changes nothing; the client re-reads and retries. A write without preconditions is merged field by field like a REST `PATCH`.
- **CTag and sync token** (`urn:opentodo:sync:<n>`) are the position of your op log, shared by all your lists; incremental `sync-collection` reports list changed tasks and the removed ones (deleted, purged or moved away). Tokens never expire; a token from a future position (after restoring an older backup) is refused so the client starts over.
- Supported: `PROPFIND` (Depth 0 and 1), `REPORT` `calendar-query` (VTODO, `time-range`, `prop-filter` with `is-not-defined` and `text-match`), `calendar-multiget` and `sync-collection`, `GET`, `HEAD`, `PUT`, `DELETE`, `MKCALENDAR`, extended `MKCOL` for a calendar (RFC 5689), `PROPPATCH`, `OPTIONS` (`DAV: 1, 3, calendar-access, extended-mkcol`). A resource is at most 1 MB and its preserved properties at most about 60 KB; one content line may be at most 64 KB after unfolding.

## Push to calendar apps

Calendar apps normally learn about a change only when they poll. With **Push to calendar apps** on (Settings → Integrations → Calendars → CalDAV apps, owner only, off by default; `OPENTODO_CALDAV_PUSH=true` presets it on first start), apps that speak [WebDAV-Push](https://github.com/bitfireAT/webdav-push) sync within about a minute of a change made on any device. DAVx⁵ (4.4.10 and later) does, through a [UnifiedPush](https://unifiedpush.org/) distributor or Google's push service; turn on push in its account settings.

- **What the push service sees.** The app chooses the push service. It receives one encrypted message per change, at most one per subscription every 30 seconds, holding only the list's topic (a random-looking id) and its new sync token: never a task, a list name or a person. It does learn *when* your lists change, which is why the switch is off by default.
- **Subscriptions.** The app subscribes with its app password, to the lists that password syncs. A subscription lasts 3 to 7 days and the app renews it; at most 20 per user. Revoking the app password ends its subscriptions, and so do signing out everywhere, a deactivated or deleted account, and the push service saying the subscription is gone.
- **Needs web push.** The server's VAPID key signs the messages, so the switch is offered only while [web push](push-notifications.md) is on (`OPENTODO_PUSH` not `off`). Not on the public demo.
- The endpoint answers `DAV: …, webdav-push`, the `transports`, `topic` and `supported-triggers` properties on the calendar home and each list, `POST` with a `push-register` body there (201 or 204 with `Location` and `Expires`; 403 `push-not-available`, `invalid-subscription` or `no-supported-trigger`), `DELETE` on the registration URL with the password that registered it, and `Push-Dont-Notify` on `PUT` and `DELETE`, which skips only the writing password's own registrations and only that write's changes.

## Limits

Not supported: events (VEVENT; to see other calendars' events in Day and Week, or to subscribe to your tasks from a calendar app that has no CalDAV, see [Calendar feeds](calendar-feeds.md)), scheduling and invitations, free/busy, calendar sharing through CalDAV (use project sharing), CardDAV, attachments, "this and following" changes of a series, server-side recurrence expansion, and OpenTodo acting as a client of another CalDAV server.

Thunderbird and todoman were run against a real server with the scenario below (served due forms, deadlines, the date shapes, estimates, alarms, completing a repeating task, moves, deletion and incremental sync); what each sent is kept in `internal/caldav/testdata/thunderbird-158/` and `todoman-4.7/` and pinned by `internal/httpapi/caldav_clients_test.go`. The other rows rest on recorded-style fixtures and protocol tests (`internal/caldav/testdata/`, `caldav_interop_test.go`) until someone runs them on the real app:

| Client | Due forms | Deadline | Date shapes | Estimates | Alarms both ways | Recurrence completion | Moves | Deletion | Incremental sync | Single occurrence (EXDATE/override) | Subtask hierarchy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Apple Reminders (iOS) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-31) | not verified (2026-11-11) |
| Apple Reminders (macOS) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-31) | not verified (2026-11-11) |
| Thunderbird 158.0.1 (Linux, 2026-10-22) | works; the task dialog writes times in your default time zone | works: Start is the due date, Due the deadline | works; clearing only Due keeps the due date (Start stays), clear both | kept (not shown) | works both ways; a changed alarm replaces the reminder | works: completing an occurrence in the task list completes it | dragging or changing Start moves the task; changing only Due sets a deadline | works | works (sync token) | not verified (2026-10-31) | not verified (2026-11-11) |
| todoman 4.7.0 + vdirsyncer 0.21.0 (2026-10-22) | works; times are rewritten in UTC (same instant) | works | works | kept (not shown) | kept (todoman has no alarms) | the next occurrence arrives as a new task; the done one keeps no rule | works | works | works (etags, no sync token) | not verified (2026-10-31) | not verified (2026-11-11) |
| DAVx⁵ + Tasks.org | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-31) | not verified (2026-11-11) |
| DAVx⁵ + jtx Board | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-31) | not verified (2026-11-11) |
| Tasks CalDAV Sync 1.6.1 (Obsidian 1.15 plugin, Linux, OpenTodo 1.3.0, 2026-11-13) | works; the plugin writes dates only and keeps the time of a task that has one | works: ⏳ (`DTSTART`) and a different 📅 (`DUE`) become the due date and the deadline | not verified (2026-11-13) | not verified (2026-11-13) | not verified (2026-11-13) | completing a weekly task in OpenTodo works, but the plugin then replaces the series with a new task (its issue 179) | not verified (2026-11-13) | works: the task goes to the Trash and the plugin sees the removal | not verified (2026-11-13) | not verified (2026-11-13) | not verified (2026-11-13) |
| Mitra | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-21) | not verified (2026-10-31) | not verified (2026-11-11) |

"Not verified" means the behaviour has not been tried on that client yet; the guide does not claim it works there. Each column is one block of the [verification script](caldav-verification.md), which also says how to send a run's results and fixtures. Testers are welcome: see issue #9.

## End-to-end encryption

CalDAV is not available for accounts with [end-to-end encryption](e2ee.md): calendar clients can neither read encrypted titles nor write them back, and serving placeholders would let a client overwrite the real titles. For such an account `/dav/` answers 403 and creating an app password answers 409 `encryption_enabled`; existing app passwords stop working until encryption is turned off.

## Downgrading

An older server answers 404 for `/dav/` and refuses `ical_extra` operations from newer devices. Remove the CalDAV accounts from your calendar apps before downgrading.
