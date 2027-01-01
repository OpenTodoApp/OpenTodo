# date-time-preferences Specification

## Purpose

Lets each user choose how dates and times look and how weeks start (date format, time format, first day of the week) once, and has every date and time the web app shows or accepts follow that choice on all of the user's devices.

## Requirements

### Requirement: Date and time preferences
Each user SHALL have four preferences:
- date format: `system`, `day-month`, `day-month-dots`, `month-day` or `iso`
- time format: `system`, `12h` or `24h`
- first day of the week: `system`, `mon`, `sun` or `sat`
- day start: a time of day `HH:MM` from `00:00` to `06:00`, after which a new day begins for that person

The first three SHALL default to `system`, which follows the locale of the interface language (OpenSpec `localization`; the browser locale while the language is `system`) and its week information where available, else Monday. The day start SHALL default to `00:00`, the calendar midnight, which keeps today's behaviour. `day-month-dots` SHALL be `day-month` with numeric dates written with dots (`14.10.2026`) in every interface language, so changing the language does not change it; quick add, date fields and note template placeholders read and write it as `day-month`, the placeholders with dots. A client SHALL treat an unknown or missing value as `system`, and a missing, malformed or out-of-range day start as `00:00`, in every case keeping the stored value unchanged.

#### Scenario: New account
- **WHEN** a user who never opened the preferences views a task due on 2026-10-14 at 15:00
- **THEN** it is shown exactly as the browser locale formats it, as before this change

#### Scenario: Unknown value from a newer client
- **WHEN** a device receives a date format value it does not know
- **THEN** it formats dates as `system` and keeps the stored value unchanged

#### Scenario: System follows the chosen language
- **WHEN** the browser locale is `en-US`, the interface language is German and the three preferences are `system`
- **THEN** a task due on 2026-10-14 at 15:00 is shown as `14.10.2026`, `15:00`, and weeks start on Monday

#### Scenario: Browser region is kept
- **WHEN** the browser prefers `de-CH` and the interface language is German
- **THEN** `system` formats follow `de-CH`

#### Scenario: Day start out of range
- **WHEN** a device receives a day start of `09:00`, `4am` or an empty string
- **THEN** it behaves as if the day started at `00:00` and keeps the stored value unchanged

#### Scenario: Day start with minutes from a newer client
- **WHEN** a device receives a day start of `03:30`
- **THEN** it treats 03:29 as the previous day and 03:30 as the new day, even though its own Settings offer whole hours only

#### Scenario: Dots whatever the language
- **WHEN** the date format is `day-month-dots` and the interface language is English
- **THEN** a task due on 2026-10-14 is shown as `14.10.2026` where numeric dates are shown, and quick add reads `3.11` as 3 November

### Requirement: Preferences are personal, synced and offline
The preferences SHALL be written as operations on the user's personal data, so that they apply on every device of that user and never on another user's. They SHALL be editable offline and take effect at once on the editing device. Concurrent edits SHALL converge per preference by last-writer-wins.

#### Scenario: Change on one device
- **WHEN** the user sets the time format to `24h` on a laptop and a phone later syncs
- **THEN** both devices show times on a 24-hour clock

#### Scenario: Change offline
- **WHEN** the device is offline and the user sets the date format to `iso`
- **THEN** dates on that device are shown as `2026-10-14` immediately, and the change reaches the other devices on the next sync

#### Scenario: Concurrent edits
- **WHEN** device A sets the date format to `day-month` and device B sets it to `month-day`, both offline, and both sync
- **THEN** every device ends with the value written with the greater timestamp

#### Scenario: Included in the export
- **WHEN** a user with the date format `iso` downloads their JSON export
- **THEN** the export contains their date, time and week preferences, and importing it into a new account restores them

#### Scenario: Not shared with project members
- **WHEN** a user who shares a project with someone changes their preferences
- **THEN** the other member's devices keep their own formats

### Requirement: Date format
The date format SHALL apply to every user-facing date in the web app. With `day-month`, compact dates SHALL read like `14 Oct` and numeric dates like `14/10/2026`. With `month-day`, they SHALL read like `Oct 14` and `10/14/2026`. With `iso`, they SHALL read like `2026-10-14`. A year SHALL be added to a compact date outside the current year. Month and weekday names SHALL come from the interface language's locale (OpenSpec `localization`).

#### Scenario: Day-month in a list
- **WHEN** the date format is `day-month` and a task is due on 2026-11-03, more than a week ahead
- **THEN** its row shows `3 Nov`

#### Scenario: Other year
- **WHEN** the date format is `month-day` and a task is due on 2027-02-03
- **THEN** its row shows `Feb 3, 2027`

#### Scenario: Relative words are kept
- **WHEN** a task is due today or tomorrow
- **THEN** the row still shows `Today` or `Tomorrow`, whatever the date format

#### Scenario: Names in the interface language
- **WHEN** the interface language is French, the date format is `day-month` and a task is due on 2026-11-03
- **THEN** its row shows `3 nov.` and a date heading reads `mardi 3 nov.`

### Requirement: Time format
The time format SHALL apply to every user-facing time of day in the web app. `12h` SHALL show times like `3:00 PM`, `24h` like `15:00`, and `system` SHALL follow the interface language's locale (OpenSpec `localization`). This includes the due shown while scheduling (Process the Inbox, Focus) and its announcements, and a zone-fixed due time is shown in the viewer's zone there as everywhere. Stored values SHALL not change: a due time stays `HH:MM` and instants stay Unix milliseconds.

#### Scenario: 12-hour clock
- **WHEN** the time format is `12h` and a task is due at `15:00`
- **THEN** it is shown as `3:00 PM` and its stored due time is still `15:00`

#### Scenario: Timestamps follow the format
- **WHEN** the time format is `24h` and the user views a comment written at 3:05 PM
- **THEN** its timestamp shows `15:05`

#### Scenario: Day period in the interface language
- **WHEN** the interface language is Spanish, the time format is `12h` and a task is due at `15:00`
- **THEN** it is shown as `3:00 p. m.`

#### Scenario: Due time in Process the Inbox
- **WHEN** the time format is `12h` and Process the Inbox shows a task due at `15:00`
- **THEN** the card reads the due time as `3:00 PM`, as the task's row does

### Requirement: First day of the week
The first day of the week SHALL decide where weeks start in every week-shaped display of the web app: the Week view and the calendar of a date field.

#### Scenario: Sunday start in the date picker
- **WHEN** the first day of the week is `sun` and the user opens a date field's calendar
- **THEN** each week row starts on Sunday

### Requirement: Date and time entry follows the preferences
The due date, due time and reminder fields of task editing SHALL display their value in the user's formats, and SHALL accept typed input in the date format, ISO dates, and relative words (`today`, `tomorrow`, weekday names). Time fields SHALL accept 12-hour and 24-hour input in any time format. Unparseable input SHALL be rejected with a visible message and SHALL not change the task. The example dates a date field shows (its placeholder and the examples in its error message) SHALL be written in the user's date format.

#### Scenario: Typed day-month date
- **WHEN** the date format is `day-month` and the user types `3/11` into the due date field and confirms
- **THEN** the task is due on 3 November of the next year in which that date is not in the past

#### Scenario: Time typed in the other style
- **WHEN** the time format is `24h` and the user types `3pm` into the due time field
- **THEN** the due time becomes `15:00` and the field shows `15:00`

#### Scenario: Invalid input
- **WHEN** the user types `31/02` into a due date field and confirms
- **THEN** the field shows that the date is not valid and the task's due is unchanged

#### Scenario: Placeholder in the chosen order
- **WHEN** the date format is `month-day` and the user opens the When editor of a task without a date
- **THEN** the date field's placeholder and its error message for unparseable input show example dates in month-day order, never a fixed `22/10`

### Requirement: Date fields have a keyboard-operable calendar
Every date field in task editing SHALL offer a calendar to pick a date. Its weeks SHALL start on the preferred first day, today and the selected date SHALL be marked, and it SHALL be fully operable by keyboard: arrows move by day and week, Page Up and Page Down by month, Enter picks and Escape closes.

#### Scenario: Pick by keyboard
- **WHEN** the due date field's calendar is open on 14 October and the user presses the right arrow twice and Enter
- **THEN** the task is due on 16 October and the calendar closes

### Requirement: Preferences in Settings
Settings SHALL offer a Date and time panel with the four preferences and a live preview of a sample date, time and week. The day start SHALL be offered as the whole hours from `00:00` (named as midnight) to `06:00`, each shown in the user's time format, with one line explaining that work done before that time counts for the previous day; the preview SHALL name the day the device currently considers today. A change SHALL apply at once, without a reload. The preview SHALL be one "Sample" box under the four rows, set in the body text style: a heading line naming today as the app names it, then the sample values as they appear in the app (a due date chip, a full date, a due time, a comment time) in a two-column grid of label and value aligned on one axis, then the week strip starting on the chosen first day with today marked; it SHALL fit within the card's width at 360 px without wrapping a value.

#### Scenario: Live preview
- **WHEN** the user switches the time format from `24h` to `12h` in Settings
- **THEN** the preview shows `3:00 PM` and open views show 12-hour times without a reload

#### Scenario: Pick a day start at night
- **WHEN** it is 01:30 on Thursday 15 October and the user sets the day start to `04:00`
- **THEN** the preview says today is Wednesday 14 October, the Today view behind the panel lists Wednesday's tasks without a reload, and the setting reaches the user's other devices on the next sync

#### Scenario: Keyboard
- **WHEN** the user tabs to the day start control and chooses a value with the arrow keys
- **THEN** the value is written and the preview updates, with no mouse

#### Scenario: Sample box on a phone
- **WHEN** the user opens Date and time at 360 px
- **THEN** the Sample box shows today's heading, four label and value lines aligned on one axis, and the week strip, with no value wrapped and nothing wider than the card

### Requirement: Logical today
The web app SHALL compute one logical today per device: the local calendar date, or the previous date while the local time is before the day start. Every screen and rule that asks which day it is SHALL use it and SHALL move to the next day within a minute of the day start while the app stays open. The preference is applied when reading: stored dates and instants never change, nothing new is written, and devices converge as before.

#### Scenario: Night owl at half past one
- **WHEN** the day start is `04:00`, the local time is 01:30 on Thursday 15 October, and a task is due on Wednesday 14 October
- **THEN** the task is listed under Today, not Overdue, Upcoming begins with Thursday as "Tomorrow", and the sidebar's Today count includes it

#### Scenario: Rollover at the day start
- **WHEN** the day start is `04:00` and the app shows Today at 03:59
- **THEN** within a minute after 04:00, Wednesday's open tasks move to Overdue and Thursday's are listed under Today, without a reload or a data change

#### Scenario: Completion counted for the day being lived
- **WHEN** the day start is `04:00` and the user completes a task at 01:30 on Thursday 15 October
- **THEN** the task's `completed_at` is the real instant, and the Completed logbook, Statistics and the Loop pulse count it for Wednesday 14 October

#### Scenario: Midnight default is unchanged
- **WHEN** the day start is `00:00` or the row has none
- **THEN** every screen behaves exactly as before this change

#### Scenario: Two devices, different clocks
- **WHEN** a laptop with the day start applied and a phone that has not yet synced the preference both show the same tasks
- **THEN** they may name different days as today until the phone syncs, but neither writes anything because of it, and after sync both show the same lists from the same rows

#### Scenario: Offline
- **WHEN** the device is offline at 02:00 with a day start of `03:00`
- **THEN** Today, Statistics and the habit streaks use yesterday as today from local data, and the stored preference is read from the local copy of the row

### Requirement: Logical day of an instant
The day an instant belongs to (a completion, a creation, a finished Daily check) SHALL be decided the same way as the logical today: its local calendar date, or the previous date when its local time is before the day start. Lists, groupings and counts SHALL use this day; the instant itself is stored unchanged.

#### Scenario: Completion before the day start
- **WHEN** the day start is `04:00` and a task has `completed_at` at 01:30 on Thursday 15 October
- **THEN** its logical day is Wednesday 14 October everywhere the day is shown or counted

#### Scenario: Completion after the day start
- **WHEN** the day start is `04:00` and a task has `completed_at` at 04:00 on Thursday 15 October
- **THEN** its logical day is Thursday 15 October

### Requirement: API clients read the time format
`GET /api/v1/me` SHALL carry `time_format`, the account's time format: `"12h"`, `"24h"`, or `"system"` when the account follows its language, has never chosen, or holds a value the server does not know. The field is read-only here; the preference is written through sync like every preference, so a change on one device is in the answer as soon as the server has the op. It needs the same credentials as the rest of the answer.

#### Scenario: A chosen 12-hour clock
- **WHEN** the user chose the 12-hour time format on any device and a REST client calls `GET /api/v1/me`
- **THEN** the answer carries `"time_format": "12h"`

#### Scenario: Never chosen
- **WHEN** the account has never set a time format
- **THEN** the answer carries `"time_format": "system"`

#### Scenario: Without credentials
- **WHEN** a request to `GET /api/v1/me` has no session or token
- **THEN** it is answered `401 unauthorized` and carries no preference

### Requirement: Quick-add preview chips follow the time format
A due chip that `POST /api/v1/quick-add/parse` returns SHALL write its time on the account's clock: `"9:00 PM"` when the time format is `"12h"`, `HH:MM` when it is `"24h"`, and on `"system"` or unset the clock of the account's language (12-hour for English), as the server's other texts do. The parsed `fields.due.time` stays `HH:MM`.

#### Scenario: A 12-hour account previews an evening time
- **WHEN** an account with the 12-hour time format parses `Do the thing tomorrow 9pm`
- **THEN** the due chip's text ends in `9:00 PM` and `fields.due.time` is `"21:00"`

#### Scenario: A 24-hour account
- **WHEN** an account with the 24-hour time format parses the same line
- **THEN** the due chip's text ends in `21:00`

#### Scenario: An account on the system format
- **WHEN** an account with no time format chosen parses the same line in German
- **THEN** the due chip's text ends in `21:00`, and in English it ends in `9:00 PM`

### Requirement: Date group headings name another year
A date group heading (Upcoming's days, a list grouped by date, the display) for a date outside the logical today's year SHALL name its year in the date format the person chose, as compact dates do; a heading in the current year SHALL not.

#### Scenario: Next year in Upcoming
- **WHEN** today is 24 December 2026 and Upcoming lists a task due Wednesday 3 February 2027 with the day-month format
- **THEN** its heading reads "Wednesday 3 Feb 2027"

### Requirement: The planned day is the do date
Every text of the interface that names the day a task is planned for SHALL call it the **do date** ("Do date", "Do time", "Do on {date}", "Do today"), and "due" SHALL not name it; the **deadline** SHALL keep its name. Where another requirement names a control or option "Due date" or "Due time", the interface SHALL read "Do date" or "Do time". The stored field, the API, filter keywords and quick add's words SHALL not change.

#### Scenario: The reminder menu
- **WHEN** the user opens Add reminder on a task with a do time and a deadline
- **THEN** its sections read "Before the do time" and "Before the deadline"

#### Scenario: Quick add still reads due
- **WHEN** the user types "Pay rent due friday remind me at due time"
- **THEN** the task's do date is Friday and it has a reminder at its do time
