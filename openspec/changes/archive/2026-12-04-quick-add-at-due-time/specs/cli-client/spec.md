# Spec Delta

## MODIFIED Requirements

### Requirement: Add and edit tasks
`ot add <title>` SHALL create a task with optional `--project`, `--due`, `--time`, `--priority 1..4`, repeatable `--label`, `--note`, `--repeat <rule>`, repeatable `--remind <phrase>`, `--origin-url <url>`, `--deadline <date>`, `--start <date|someday>`, `--evening`, repeatable `--blocked-by <ref>` and `--location <where>`, and print its id. `ot edit <ref>` SHALL change the same fields except `--remind`; `none` (or `--note ""`, `--evening=false`) clears one, and `--blocked-by` on edit replaces the whole list. `--due`, `--deadline` and `--start` SHALL accept `YYYY-MM-DD`, `today`, `tomorrow` and weekdays, `--start` also `someday`; a value that is not one of these SHALL exit with code 2 before any request. `--blocked-by` SHALL take a task id or an unambiguous id prefix of a task the account can see and send the resolved ids; `--location` SHALL take the name or id of one of the account's saved locations (sent as a link to it with its current values), a `lat,lon` pair (sent as coordinates), or `none`, and an unknown name SHALL exit with code 1 naming it before the task is written. `--repeat` SHALL send the canonical rule; `--remind` SHALL resolve a phrase like `30 min before`, `at due time`, `at 9` or `tomorrow at 9` against the due date. `--origin-url` SHALL accept only an `http` or `https` URL or an app link (OpenSpec `app-links`), derive the provider and issue id for a recognised host on the client, and send the origin with the task (an app link as `kind: "url"`); `ot list` and its siblings SHALL carry `origin` in `--json` output and print the origin's id, host or app (an app link's scheme, capitalised) as a column of the table when any listed task has one.

#### Scenario: Add with attributes
- **WHEN** the user runs `ot add "Call the plumber" --project Home --due tomorrow --time 09:00 --priority 2`
- **THEN** the created task has that title, project, tomorrow's date, time `09:00`, priority 2, and its id is printed

#### Scenario: Add with a start and a deadline
- **WHEN** the user runs `ot add "Quarterly report" --start monday --deadline 2026-11-06 --json`
- **THEN** the created task has `start` set to next Monday's date, `deadline: "2026-11-06"`, no due date, and the JSON output carries both

#### Scenario: Park in Someday from a script
- **WHEN** the user runs `ot edit 8c2a --start someday`
- **THEN** the task's `start` is `someday`, its due date is kept as stored, and the human output says it was parked

#### Scenario: Evening and its clearing
- **WHEN** the user runs `ot edit 8c2a --evening` and later `ot edit 8c2a --evening=false`
- **THEN** the task's `evening` is true after the first command and false after the second, with no other field changed

#### Scenario: Waiting for another task
- **WHEN** the user runs `ot add "Install shelves" --project Home --blocked-by 91f0` and `91f0` is the prefix of exactly one open task in Home
- **THEN** the created task's `blocked_by` holds that task's id and `ot list --blocked` lists it

#### Scenario: Ambiguous blocker prefix
- **WHEN** `--blocked-by 9` matches several tasks
- **THEN** the command exits with code 1 listing the candidates and sends no write

#### Scenario: Location by saved location
- **WHEN** the user runs `ot edit 8c2a --location Gym` and Gym is one of the account's saved locations
- **THEN** the task's location is written as a link to Gym with its current name, address and coordinates, and `ot edit 8c2a --location none` removes it

#### Scenario: Location by coordinates
- **WHEN** the user runs `ot add "Meet the plumber" --location 45.4642,9.1900`
- **THEN** the created task's location holds those coordinates and no name or address

#### Scenario: Add from an issue
- **WHEN** the user runs `ot add "Fix the login timeout" --origin-url https://github.com/o/r/issues/7 --json`
- **THEN** the created task's origin is `{kind: "issue", provider: "github", id: "o/r#7", url: "https://github.com/o/r/issues/7"}`, the JSON output carries it, and no request went to that host

#### Scenario: Add from any page
- **WHEN** the user runs `ot add "Read this" --origin-url https://example.org/post`
- **THEN** the task's origin is `{kind: "url", url: "https://example.org/post"}`

#### Scenario: Unsafe origin URL
- **WHEN** `--origin-url javascript:alert(1)` is given
- **THEN** the command exits with code 2 before any request is sent

#### Scenario: Link into another app
- **WHEN** the user runs `ot add "Read the paper" --origin-url zotero://select/items/ABC`
- **THEN** the task's origin is `{kind: "url", url: "zotero://select/items/ABC"}` (OpenSpec `app-links`), and the list's origin column reads "Zotero"

#### Scenario: Clear the origin
- **WHEN** the user runs `ot edit 8c2a --origin-url none`
- **THEN** the task's origin is removed and its other fields are kept

#### Scenario: Invalid priority
- **WHEN** `--priority 7` is given
- **THEN** the command exits with code 2 before any request is sent

#### Scenario: Invalid start word
- **WHEN** `--start later` or `--deadline 2026-02-30` is given
- **THEN** the command exits with code 2 before any request is sent

#### Scenario: Server rejects the write
- **WHEN** the server answers a write with an `invalid_input` error
- **THEN** the command exits with code 1 and prints the server's message verbatim

#### Scenario: Add with a rule and two reminders
- **WHEN** the user runs `ot add "Backup check" --due monday --time 09:00 --repeat "Every Week" --remind "30 min before" --remind "1 day before"`
- **THEN** the task is created with rule `every week` and two relative reminders with offsets −30 and −1440 minutes, in that order, and its id is printed

#### Scenario: Reminder at due time
- **WHEN** the user runs `ot add "Call mom" --due today --time 19:00 --remind "at due time"`
- **THEN** the task is created with one relative reminder with offset 0, which fires at `19:00`, and its id is printed

#### Scenario: Invalid rule rejected locally
- **WHEN** `--repeat "every blursday"` is given
- **THEN** the command exits with code 2 with the grammar's error message before any request is sent

#### Scenario: Clear the rule
- **WHEN** the user runs `ot edit 8c2a --repeat none` on a recurring task
- **THEN** the task's rule is cleared and its due date is kept

#### Scenario: Reminder phrase without a due date
- **WHEN** the user runs `ot add "Prepare slides" --remind "1 day before"`
- **THEN** the task is created and a relative reminder with offset −1440 minutes is created with no firing time, and the human output says it fires once the task has a due date

#### Scenario: Idempotent retry with reminders
- **WHEN** the user runs `ot add "Flight" --due 2026-11-03 --time 06:00 --remind "1 day before" --idempotency-key trip-flight --json` twice
- **THEN** both runs print the same task id and exactly one task and one reminder exist

#### Scenario: Agent token writes planning fields
- **WHEN** the stored token has scope `agent`, both assistant switches are on, and the user runs `ot edit 8c2a --start someday --deadline 2026-11-06`
- **THEN** the write succeeds through the agent content routes, is attributed to the assistant in the task's history, and is recorded as `agent.write`

### Requirement: Natural-language line in `ot add`
`ot add --natural <line>` SHALL parse the line with the quick-add grammar (dates, times, ordinal weekdays, `#project`, `@label`, priority, estimate, time spent, recurrence, reminders) and create the task, its reminders and, for a `<spent>/<estimate>` token, one closed time entry from the result. Languages come from `--lang`, else the process locale, with English always active; numeric dates follow the first language and weeks start on Monday. For every line in the shared quick-add vectors the result SHALL equal the web parser's. Without `--natural` the title is taken verbatim.

#### Scenario: Line with a rule and a reminder
- **WHEN** the user runs `ot add --natural "Water plants every Monday remind me at 8 #home"` on Friday 2026-10-09 with a project named Home
- **THEN** the created task has title `Water plants`, project Home, due `2026-10-12`, rule `every monday`, and one relative reminder with offset −60 minutes, and the task id is printed

#### Scenario: Line with a due-time reminder
- **WHEN** the user runs `ot add --natural "Call mom today at 19:00 remind me at due time"`
- **THEN** the created task has title `Call mom`, is due today at `19:00`, and has one relative reminder with offset 0, and the task id is printed

#### Scenario: German line
- **WHEN** the user runs `ot add --natural --lang de "Zahnarzt nächsten Mittwoch um 15 Uhr erinnere mich 30 Minuten vorher"`
- **THEN** the task is due next Wednesday at `15:00` with a relative reminder of −30 minutes and the title `Zahnarzt`

#### Scenario: Dry run shows every request
- **WHEN** the user runs `ot add --natural "Flight 3 Nov at 06:00 remind me 1 day before" --dry-run --json`
- **THEN** stdout lists a planned `POST /api/v1/tasks` and a planned `POST /api/v1/reminders` whose `task_id` is the planned task's placeholder, nothing is created, and the exit code is 0

#### Scenario: Unknown project token stays in the title
- **WHEN** the user runs `ot add --natural "Read #nosuch tomorrow"` and no project matches `nosuch`
- **THEN** the task is created in the Inbox with title `Read #nosuch`, due tomorrow, and no error

#### Scenario: Reminder request fails after the task was created
- **WHEN** the server accepts the task but answers the reminder request with an error
- **THEN** the command prints the server's message, names the created task id so the user can add the reminder by hand, and exits with code 1

#### Scenario: Read token
- **WHEN** the stored token has scope `read` and the user runs `ot add --natural "Call mum remind me at 9"`
- **THEN** no request is sent, the exit code is 5 and the error code is `insufficient_scope`

#### Scenario: Spent and estimate from the line
- **WHEN** the user runs `ot add --natural "Draft the offer 30m/2h" --dry-run --json`
- **THEN** stdout lists a planned `POST /api/v1/tasks` with `estimate_minutes: 120` and a planned `POST /api/v1/time-entries` with the task's placeholder, a `startedAt` 30 minutes before `endedAt`, and nothing is created

#### Scenario: Ordinal weekday line
- **WHEN** the user runs `ot add --natural "Board every 2nd Tuesday of the month at 10:00"` on Saturday 2026-10-10
- **THEN** the created task has title `Board`, rule `every 2nd tuesday`, due `{date: "2026-10-13", time: "10:00"}`, and the task id is printed
