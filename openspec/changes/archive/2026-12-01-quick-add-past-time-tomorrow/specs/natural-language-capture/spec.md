## MODIFIED Requirements

### Requirement: Date and time phrases
The parser SHALL recognise relative day words, weekday names with an optional "next", "in N days/weeks/months", "next week/month", month-and-day and numeric dates, and 12-hour or 24-hour times optionally preceded by "at". Dates SHALL resolve against the viewer's local date, always to today or later, and a time without a date SHALL mean today, or tomorrow when it is already past today (see "A time already past today means tomorrow"). The result SHALL be stored as the floating `{date: "YYYY-MM-DD", time?: "HH:MM"}` due value.

#### Scenario: Next weekday with time
- **WHEN** today is Friday 2026-10-09 and the user enters `Dentist next Wed at 3pm`
- **THEN** the task is due `{date: "2026-10-14", time: "15:00"}` and its title is `Dentist`

#### Scenario: Time only
- **WHEN** the user enters `Call back 16:30` with no date phrase before 16:30
- **THEN** the task is due today at `16:30`

#### Scenario: Date in the past rolls forward
- **WHEN** today is 2026-10-09 and the user enters `Renew passport 3 Feb`
- **THEN** the task is due `2027-02-03`

## ADDED Requirements

### Requirement: A time already past today means tomorrow
When a quick-add line has a time and no date phrase, no time that fixes its own date (`in 2 hours`), no recurrence start phrase and no deadline of today, and that time is earlier than now on the viewer's logical today, the due date SHALL be the first day after the logical today on which that time is still ahead of now; a time still ahead, or exactly now, SHALL stay today. A day the line names (`today`, `tonight`, a part of the day, a weekday, a date, or a deadline of today such as `by today`) SHALL keep its date even when the time has passed. A recurrence without a date or start phrase SHALL start on its first occurrence on or after that day in that case, so the first occurrence is the first one whose time is still ahead. The comparison SHALL use the viewer's day start: while the wall clock is before the day start, now belongs to the calendar day after the logical today, so a time between midnight and now falls two days after the logical today. A routine run SHALL NOT apply this rule: it reads a line's times against the run's day, so a run that starts late keeps a passed time on that day. The due chip SHALL show the resolved day before the task is saved. Parsing stays pure and offline: the reference date, time and day start come from the device, the result is written as the usual local operation set and converges like any created task.

#### Scenario: A past time is tomorrow
- **WHEN** it is 16:05 on Friday 2026-10-09 and the user enters `Get milk at 4pm` or `Get milk 4pm`
- **THEN** the title is `Get milk` and the task is due `{date: "2026-10-10", time: "16:00"}`

#### Scenario: A time still ahead is today
- **WHEN** it is 15:59 on 2026-10-09 and the user enters `Get milk at 4pm`
- **THEN** the task is due `{date: "2026-10-09", time: "16:00"}`

#### Scenario: Exactly now and one minute past
- **WHEN** the user enters `Get milk at 4pm` at 16:00, and again at 16:01, on 2026-10-09
- **THEN** the first task is due 2026-10-09 and the second 2026-10-10, both at 16:00

#### Scenario: An explicit today stays today
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Get milk today 4pm`, or `Call tonight at 7pm` at 20:00
- **THEN** the task is due on 2026-10-09 at the typed time, which is overdue

#### Scenario: A relative time is unchanged
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call in 2 hours`
- **THEN** the task is due `{date: "2026-10-09", time: "18:05"}`

#### Scenario: A recurrence starts on its next occurrence still ahead
- **WHEN** it is 16:05 on Friday 2026-10-09 and the user enters `Stretch every day at 4pm`, or at 10:00 `Gym every friday at 7am`
- **THEN** the first is due `{date: "2026-10-10", time: "16:00"}` with the rule `every day`, and the second `{date: "2026-10-16", time: "07:00"}` with the rule `every friday`

#### Scenario: A start phrase keeps its date
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Stretch every day starting today at 4pm`
- **THEN** the task is due `{date: "2026-10-09", time: "16:00"}` with the rule `every day`

#### Scenario: The day start
- **WHEN** the day start is 04:00, it is 01:00 on Saturday 2026-10-10 so the logical today is Friday 2026-10-09, and the user enters `Call at 4pm` or `Call at 2am`
- **THEN** the task is due on 2026-10-10 at 16:00 or 02:00, and the chip reads Tomorrow

#### Scenario: A time between midnight and now before the day start
- **WHEN** the day start is 04:00, it is 01:00 on Saturday 2026-10-10 so the logical today is Friday 2026-10-09, and the user enters `Call at 12:30am`
- **THEN** the task is due `{date: "2026-10-11", time: "00:30"}`, the first 00:30 still ahead

#### Scenario: A deadline of today names the day
- **WHEN** it is 10:00 on 2026-10-09 and the user enters `Call 9am by today` or `Call at 9am by tonight`
- **THEN** the task is due `{date: "2026-10-09", time: "09:00"}` with the deadline 2026-10-09, not a due date after its deadline

#### Scenario: A routine run reads times against the run's day
- **WHEN** a routine scheduled at 09:00 runs late, at 12:00 on 2026-10-21, and its Create tasks step reads the line `Standup at 9:30`
- **THEN** the task is due `{date: "2026-10-21", time: "09:30"}`, the run's day, on the server and in a device run alike

#### Scenario: The device's time zone
- **WHEN** the device is in Tokyo and it is 07:05 UTC on 2026-10-09 (16:05 there), and the user enters `Get milk at 4pm`
- **THEN** the task is due `{date: "2026-10-10", time: "16:00"}`, where a device in UTC would make it today

#### Scenario: The chip shows the resolved day
- **WHEN** it is 16:05 and the user types `Get milk at 4pm` in quick add
- **THEN** before saving, the due chip reads Tomorrow with the time

#### Scenario: Offline
- **WHEN** the device is offline at 16:05 and the user enters `Get milk at 4pm`
- **THEN** the task is created locally due tomorrow at 16:00 and uploads when the device reconnects, converging like any created task
