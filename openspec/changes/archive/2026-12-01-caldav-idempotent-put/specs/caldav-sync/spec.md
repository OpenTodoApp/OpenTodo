## MODIFIED Requirements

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
