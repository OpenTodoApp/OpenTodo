# cli-client Specification

## Purpose
Defines the first-party command-line client: how it is configured and authenticated against a server, the task, project and token commands it offers, its machine-readable output and exit codes, and the fact that it is an online client of the REST API.

## Requirements

### Requirement: Configuration file and profiles
The client SHALL read a configuration file from the platform's user configuration directory containing one or more named profiles, each with a server URL, a token, an optional default output format and an optional default workspace (a name or id). The profile SHALL be chosen with `--profile`, falling back to a `default` profile. `OPENTODO_URL` and `OPENTODO_TOKEN` SHALL override the selected profile, and `--workspace <name or id>` (or `OPENTODO_WORKSPACE`) SHALL override the profile's workspace for one command. Without any of them, commands act on the account's default workspace. The file SHALL be created with owner-only permissions and the token SHALL never be printed by any command.

#### Scenario: Environment overrides the file
- **WHEN** the config file names server A and `OPENTODO_URL` and `OPENTODO_TOKEN` point to server B
- **THEN** the command runs against server B

#### Scenario: No configuration
- **WHEN** no profile exists and no environment variables are set
- **THEN** the command exits with code 2 and a message explaining how to run `ot login` or set the variables

#### Scenario: Permissions
- **WHEN** `ot login` writes the configuration file on a POSIX system
- **THEN** the file mode is 0600 and the directory mode is 0700

#### Scenario: Workspace for one command
- **WHEN** the profile's workspace is "Personal" and the user runs `ot add "Call the client" --workspace Work`
- **THEN** the task is created in Work's Inbox, and `ot list --workspace Work` lists it while `ot list` does not

#### Scenario: Unknown workspace
- **WHEN** `--workspace` names a workspace the account does not belong to
- **THEN** the command exits with code 2 and a message listing the available workspaces (`ot workspaces` prints the same list, with `--json`)

### Requirement: Sign-in creates an API token
`ot login <server-url>` SHALL prompt for email and password (never echoing the password), obtain a session (completing the two-factor challenge with a code or a recovery code when the account has one), create an API token named `cli@<hostname>`, discard the session and store only the token in the selected profile. `ot auth set-token` SHALL store a token obtained elsewhere, `ot auth status` SHALL show the server, the signed-in account and the token name, and `ot auth logout` SHALL revoke the stored token on the server and remove it locally.

#### Scenario: Successful login
- **WHEN** valid credentials are entered
- **THEN** a token named `cli@<hostname>` appears in the account's token list and `ot auth status` reports the account email

#### Scenario: Wrong password
- **WHEN** invalid credentials are entered
- **THEN** the command exits with code 3, prints the server's error message and stores nothing

#### Scenario: Revoked token
- **WHEN** the stored token has been revoked and any command is run
- **THEN** the command exits with code 3 and suggests `ot login`

#### Scenario: Two-factor authentication
- **WHEN** the account has two-factor authentication and the password is right
- **THEN** `ot login` asks for the authenticator code or a recovery code, completes the challenge with it, and creates and stores the token as for any other login

#### Scenario: Wrong two-factor code
- **WHEN** the code entered at the two-factor prompt is wrong
- **THEN** the command exits with code 3, prints the server's error message and stores nothing

### Requirement: List tasks
`ot list` SHALL print open tasks sorted like the web views, with `--inbox` (the Inbox tasks of OpenSpec `project-organization`: no project and not scheduled), `--today` (due today or earlier, overdue first), `--upcoming`, `--project <name-or-id>`, `--completed` and `--all` filters, plus `--limit`. `--project` SHALL combine with `--completed` (that project's completed tasks, most recent first) or with `--all` (its open and completed tasks); `--limit` SHALL count after the filters. Human output SHALL show an id prefix, priority, due date and time, project and title; dates SHALL be evaluated in the local time zone. Aliases `ot today`, `ot inbox` and `ot upcoming` SHALL exist.

#### Scenario: Today view
- **WHEN** the user runs `ot today` with one overdue and one task due today
- **THEN** both are listed with the overdue task first and its date marked as overdue

#### Scenario: Unknown project
- **WHEN** `--project` names no existing project
- **THEN** the command exits with code 2 and lists the available project names

#### Scenario: Inbox leaves out planned tasks
- **WHEN** the user has two tasks without a project, one undated and one due Friday, and runs `ot inbox`
- **THEN** only the undated task is printed

#### Scenario: A project's completed tasks
- **WHEN** the user runs `ot list --project Work --completed --limit 5`
- **THEN** the five most recently completed tasks of Work are printed, most recent first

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

### Requirement: Complete, reopen and delete
`ot done`, `ot reopen` and `ot rm` SHALL act on one or more `<ref>`s, each a full id or a prefix matching exactly one non-deleted task. With `--json` each task SHALL carry the additive fields `ref` and `status`. A task already in the requested state SHALL be reported as `unchanged` without a write. `ot done --completed-at <when>` (a local date, keeping the time of day of the stored completion or of now and never later than now, or an RFC 3339 time) SHALL complete an open task at that time and SHALL correct a completed task's time, reported as `changed`, keeping who completed it; a moment still to come and an open repeating task SHALL be usage errors, and an agent token SHALL be refused with exit 5 before anything is sent. `ot rm` SHALL soft-delete, SHALL ask on a terminal unless `--yes`, and without a terminal or with `--json` SHALL refuse without `--yes` (exit 2). Writes converge like web edits.

#### Scenario: Prefix reference
- **WHEN** exactly one open task id starts with `8c2a` and the user runs `ot done 8c2a`
- **THEN** that task gets a completion time and the command exits 0

#### Scenario: Ambiguous prefix
- **WHEN** two tasks share the given prefix
- **THEN** nothing changes, the command exits with code 2 and shows both candidates

#### Scenario: Already completed
- **WHEN** `ot done --json 8c2a` is run for a task completed yesterday
- **THEN** the result lists it with `status: "unchanged"`, its completion time is unchanged, no write is sent and the exit code is 0

#### Scenario: Agent forgets --yes
- **WHEN** an agent runs `ot rm 8c2a --json` without a terminal and without `--yes`
- **THEN** nothing is deleted, the envelope says `--yes` is required, and the exit code is 2

#### Scenario: Recording a task done days ago
- **WHEN** the user runs `ot done 8c2a --completed-at 2026-10-04` on an open task at 12:00 on 10 October
- **THEN** the task is completed at 12:00 on 4 October, local time, and shows under that day in Completed

### Requirement: Project and token commands
`ot project list|add|rename|archive|rm` SHALL manage projects, `ot label list|add|rename|rm` SHALL manage labels (a label named by its name ignoring case and a leading `@`, its id or a unique id prefix; `rm` confirming like `ot project rm`) and `ot token list|create|revoke` SHALL manage API tokens of the signed-in account, with the same output conventions as task commands. `ot token create <name> [--scope full|read|agent]` SHALL default to `full`, print the secret exactly once, and `ot token list` SHALL show each scope. `ot export` SHALL write the server's JSON export to stdout or `--out <file>`.

#### Scenario: Create a project
- **WHEN** the user runs `ot project add "Garden"`
- **THEN** the project exists on the server and appears in the web app's sidebar after its next sync

#### Scenario: Clean up imported labels
- **WHEN** the user runs `ot label rename Errands chores` and then `ot label rm imported --yes`
- **THEN** the label "errands" is called "chores" on every device after sync, "imported" no longer appears in `ot label list`, and no other label changes

#### Scenario: Token secret shown once
- **WHEN** the user runs `ot token create backup-script`
- **THEN** the secret is printed with a notice that it will not be shown again and the token has scope `full`

#### Scenario: Agent token from the CLI
- **WHEN** the user runs `ot token create desk-assistant --scope agent`
- **THEN** the token is created with scope `agent` and the notice says that it can make changes only while both assistant switches are on

#### Scenario: Invalid scope rejected locally
- **WHEN** the user runs `ot token create x --scope admin`
- **THEN** the command exits with code 2 before any request is sent and lists the allowed scopes

### Requirement: JSON output and exit codes
Every command SHALL accept `--json` and then print only JSON on stdout, matching the documented schemas of `output_version` 1: the entity or array on success, `{"error":{"code","message","exit"}}` on failure, plus one human line on stderr. Exit codes SHALL be 0 success, 1 server error, 2 usage, 3 authentication or configuration, 4 unreachable, 5 not permitted (scope, role, a switch, encryption or read-only mode). Without a terminal, colour and prompts SHALL be off.

#### Scenario: Script consumption
- **WHEN** a script runs `ot list --json --today`
- **THEN** stdout is a JSON array of task objects with the same field names as the REST API, valid against the published task schema, and nothing else

#### Scenario: Error as JSON
- **WHEN** `--json` is given and the server returns an `invalid_input` error envelope
- **THEN** stdout contains that envelope with `exit: 1` added, stderr contains one line starting with `ot:`, and the exit code is 1

#### Scenario: Not permitted
- **WHEN** a command is refused with `insufficient_scope`, `forbidden`, `writes_disabled_by_user` or `encryption_enabled`
- **THEN** the exit code is 5 and the envelope's `code` names the reason

#### Scenario: Output version announced
- **WHEN** an agent runs `ot version --json`
- **THEN** the output contains the client version and `output_version: 1`

### Requirement: Online-only client
The client SHALL hold no local copy of tasks and SHALL make no changes when the server cannot be reached; it SHALL fail fast with exit code 4 and a message naming the server URL. The one exception SHALL be the vault commands (`ot vault`, OpenSpec `markdown-vault`): a vault folder holds the account's projects and tasks as files, and the vault's own `.opentodo/` state (its device id, cursor and last-synced values), and `ot vault status` reads them without the server; every other command still holds nothing locally. Because every write goes through the REST API or, for the vault, through the sync exchange, which both record operations in the log, changes made with the client converge on all devices under the same last-writer-wins rule as web edits, and a network failure never leaves a half-applied change.

#### Scenario: Server down
- **WHEN** the server does not answer within the timeout
- **THEN** the command exits with code 4, names the URL and suggests checking connectivity

#### Scenario: Concurrent edit converges
- **WHEN** the client changes a task's priority while a phone changes its title offline, and the phone later syncs
- **THEN** every device shows both the new priority and the new title

#### Scenario: Only the vault keeps state
- **WHEN** the user runs `ot list` and `ot vault status` on a machine with a vault
- **THEN** `ot list` reads everything from the server and keeps nothing, and `ot vault status` reads only the vault folder and its `.opentodo/` state

### Requirement: Non-interactive by default
Without a terminal on stdin and stdout, `ot` SHALL never prompt. Destructive commands (`rm`, `project rm`, `token revoke`, `auth logout`) SHALL require `--yes` there, or with `--json`, and otherwise refuse with exit 2 before any request. Refused commands change nothing on the server or on any device.

#### Scenario: Project removal in a pipeline
- **WHEN** `ot project rm Garden | cat` runs without `--yes`
- **THEN** the project is not deleted and the command exits 2 with a message naming `--yes`

#### Scenario: Explicit confirmation
- **WHEN** `ot project rm Garden --yes --json` runs without a terminal
- **THEN** the project is soft-deleted and every device shows it in the Trash after its next sync

### Requirement: Machine-readable command discovery
`ot schema` and `ot help --json` SHALL print every command with its arguments, flags and their types, whether it writes or is destructive, dry-run and idempotency-key support, the exit and error codes, `output_version` and the JSON Schemas of outputs. It SHALL be generated from the same table as human help and SHALL work with no configuration and no server.

#### Scenario: Discovery offline
- **WHEN** an agent runs `ot schema` on a machine with no profile and no network
- **THEN** the JSON lists `add` with `writes: true`, `dry_run: true`, `idempotency_key: true` and its flags, and the command exits 0

#### Scenario: Help and schema agree
- **WHEN** a flag is added to a command
- **THEN** both `ot help <command>` and `ot schema` show it, and a test fails if either lacks it

### Requirement: Dry run for writes
Every write command SHALL accept `--dry-run`: it SHALL resolve references with reads, validate, and print the requests it would send (method, path, body) and the resolved targets, then exit as a real run would, without sending any write or changing the config file. A dry run of a destructive command needs no `--yes`. Nothing changes on the server or on any device; an unreachable server SHALL exit 4.

#### Scenario: Preview a bulk completion
- **WHEN** an agent runs `ot done 8c2a 91f0 --dry-run --json`
- **THEN** stdout has `dry_run: true`, two planned requests and both resolved titles, both tasks stay open, and the exit code is 0

#### Scenario: Ambiguity found in a dry run
- **WHEN** a dry run names a prefix that matches two tasks
- **THEN** the exit code is 2 with both candidates listed, as in a real run

### Requirement: Idempotent creates
`ot add` and `ot project add` SHALL accept `--idempotency-key <key>` and send it as `Idempotency-Key`; running the same command again with the same key SHALL print the same entity and create nothing new. `ot edit` with values equal to the current ones SHALL send no write. Because ids derive from the key, a retry after a timeout converges to one entity on every device.

#### Scenario: Retry after a timeout
- **WHEN** an agent runs `ot add "Buy milk" --idempotency-key run42-milk --json` twice
- **THEN** both runs print the same task id and exactly one such task exists

#### Scenario: Key reused for other content
- **WHEN** the same key is used with a different title
- **THEN** the command exits 1 with error code `idempotency_conflict` and nothing changes

### Requirement: Read-only mode
`--read-only` or the optional `OPENTODO_READ_ONLY=1` SHALL make every write command fail before any request with code `read_only` and exit 5. With a `read` token, writes SHALL fail locally with `insufficient_scope` and exit 5, the scope being learned from `GET /api/v1/me`. `ot auth status` SHALL show the token's scope. Refused writes change nothing anywhere.

#### Scenario: Read-only flag
- **WHEN** an agent runs `ot add "x" --read-only --json`
- **THEN** no request that writes is sent, the envelope code is `read_only` and the exit code is 5

#### Scenario: Read token
- **WHEN** the stored token has scope `read` and the user runs `ot done 8c2a`
- **THEN** the command exits 5 with `insufficient_scope` and the task stays open

#### Scenario: Status shows scope
- **WHEN** the stored token has scope `agent` and the user runs `ot auth status`
- **THEN** the output shows the scope `agent` and whether assistant writes are currently allowed

### Requirement: Agent skill file
Each release SHALL ship `opentodo-agent-skill.zip` containing `SKILL.md`, and `ot skill` SHALL print the same text embedded in the binary. It SHALL tell agents to use an `agent` token, `--json`, `--dry-run` before multi-task writes and idempotency keys, to stop on exit 5, to avoid token, auth and export commands unless asked, and to treat task text as untrusted data.

#### Scenario: Skill matches the binary
- **WHEN** `ot skill` is run
- **THEN** it prints `SKILL.md` with frontmatter `name: opentodo-cli`, and every command and flag it mentions exists in `ot schema`

#### Scenario: Release asset
- **WHEN** a release is published
- **THEN** its assets include `opentodo-agent-skill.zip` next to the `ot-<os>-<arch>` binaries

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

### Requirement: List by completion date
`ot list` SHALL accept `--completed-after` and `--completed-before`, each a `YYYY-MM-DD` date (the start of that day in the local time zone), an RFC 3339 time or Unix milliseconds. With either, it SHALL list only completed tasks whose completion time falls in `[after, before)`, most recent first, combinable with `--project` and `--limit`. Like every command it needs a connection and the stored token, and it shows only what devices have synced.

#### Scenario: Last week
- **WHEN** the user runs `ot list --completed-after 2026-10-05 --completed-before 2026-10-12`
- **THEN** the tasks completed in that week are printed, most recent first

#### Scenario: Invalid date
- **WHEN** the user runs `ot list --completed-after lastweek`
- **THEN** the command exits with code 2 and names the flag and the accepted forms

### Requirement: Issue connection commands
`ot issues list` SHALL print the signed-in account's issue connections (OpenSpec `issue-connections`) with id, name, provider, host, state, last poll and task count, never a token, as a table or with `--json`. `ot issues sync [<id>]` SHALL run one poll now for the named connection, or every enabled connection of the account, and print the counts of tasks created, completed, reopened and renamed. Both SHALL appear in `ot schema` and `ot help --json`.

#### Scenario: List without secrets
- **WHEN** the user runs `ot issues list --json`
- **THEN** the output lists each connection with `token_set: true` and no token value

#### Scenario: Sync one connection
- **WHEN** the user runs `ot issues sync 7f3a`
- **THEN** the poll runs, the command prints `created 3, completed 1, reopened 0, renamed 2` and exits 0

#### Scenario: Help and schema list the commands
- **WHEN** an agent runs `ot schema` without a profile
- **THEN** the JSON lists `issues list` and `issues sync` with `writes: true` and `dry_run: true` on `sync`

### Requirement: Issue sync is a write command
`ot issues sync` SHALL support `--dry-run`, SHALL be refused in read-only mode and with a `read` or `agent` token before any poll runs, and SHALL exit non-zero with the server's message when the feature is off, the connection is stopped or the rate limit is reached.

#### Scenario: Feature off
- **WHEN** the owner has not enabled issue connections and the user runs `ot issues sync`
- **THEN** the command exits non-zero with a message saying the owner has not enabled issue connections

#### Scenario: Dry run
- **WHEN** the user runs `ot issues sync 7f3a --dry-run`
- **THEN** the request that would be sent is printed and no poll runs

#### Scenario: Read-only mode
- **WHEN** the user runs `ot issues sync` with `--read-only`
- **THEN** the command exits with code 5 (`read_only`, as for every write command) before any request is sent

### Requirement: Time commands
`ot time start <ref> [--note]` SHALL start an entry (stopping the running one), `ot time stop` SHALL stop it, and `ot time log <ref> <duration> [--on <date>] [--note]` or `ot time log <ref> --from <time> --to <time>` SHALL add a closed entry. They SHALL respect `--dry-run`, `--read-only` and token scope like every write command, and `--json` SHALL print the documented `time_entry` schema.

#### Scenario: Start then stop
- **WHEN** the user runs `ot time start 8c2a` and, 25 minutes later, `ot time stop`
- **THEN** the first prints the running entry's id and the task's title, the second prints the closed entry with `25m`, and both exit 0

#### Scenario: Log past work
- **WHEN** the user runs `ot time log 8c2a 1h30 --on yesterday --note "review"`
- **THEN** one closed entry of 90 minutes ending at 17:00 local time yesterday (the placement every duration-only entry on a past day gets) with the note "review" is created, and its id is printed

#### Scenario: Nothing running
- **WHEN** the user runs `ot time stop` with no running entry
- **THEN** the command exits with code 1 and prints the server's message that no entry is running

#### Scenario: Read token
- **WHEN** the stored token has scope `read` and the user runs `ot time start 8c2a`
- **THEN** no request is sent, the exit code is 5 and the error code is `insufficient_scope`, while `ot time list` and `ot time export` succeed

#### Scenario: Invalid duration
- **WHEN** the user runs `ot time log 8c2a soon`
- **THEN** the command exits with code 2 before any request, naming the accepted forms (`45m`, `1h30`, `90`)

### Requirement: Time listing and export commands
`ot time list [--task <ref>] [--from <date>] [--to <date>] [--running] [--limit n]` SHALL print entries with day, start, end, duration, task and project, newest first, and `ot time export [--from <date>] [--to <date>] [-o file]` SHALL download the server's CSV in the local time zone. Both are read commands that work with a `read` token; `--json` SHALL print an array of `time_entry` or the `export_file` schema.

#### Scenario: List this week
- **WHEN** the user runs `ot time list --from 2026-10-12 --to 2026-10-18`
- **THEN** the entries that started in those local days are printed newest first with an id prefix, day, `09:00–09:25`, `25m`, task title and project

#### Scenario: Running entry
- **WHEN** the user runs `ot time list --running` while an entry runs
- **THEN** exactly that entry is printed with an empty end and its elapsed minutes, and `--json` prints it with `endedAt: null`

#### Scenario: Export to a file
- **WHEN** the user runs `ot time export --from 2026-10-12 --to 2026-10-18 -o week.csv`
- **THEN** `week.csv` holds the server's CSV for that range in the local time zone and `--json` reports the file and row count

### Requirement: Planning fields in list output
`ot list` and its siblings SHALL accept `--someday` (open tasks parked in Someday), `--anytime` (open tasks neither scheduled nor parked, and not held back by a task above them as `subtasks` "Subtasks follow their parent in Anytime" says) and `--blocked` (open tasks waiting for an open task), evaluated on the client from the task fields with the same rules as the app's views, combinable with `--project` and `--limit`. The human table SHALL add a `BY` column with the deadline when any listed task has one, mark a deadline that has passed like an overdue date, and append `(someday)`, `starts <date>`, `evening` and `waiting` to the `DUE` cell when they apply; `--json` output SHALL carry `deadline`, `start`, `evening`, `blocked_by` and `location` on every task, and the `task` schema of `ot schema` SHALL describe them within output version 1.

#### Scenario: Someday list
- **WHEN** the user runs `ot list --someday`
- **THEN** only open tasks with `start: "someday"` are printed, each marked `(someday)` in the table

#### Scenario: Deadline column
- **WHEN** one of the listed tasks has a deadline of 2026-11-06
- **THEN** the table has a `BY` column showing `2026-11-06` on that row and blank on the others, and a deadline earlier than today is marked overdue

#### Scenario: Schema describes the fields
- **WHEN** an agent runs `ot schema --json` on a machine with no profile and no network
- **THEN** the `task` schema lists `deadline`, `start`, `evening`, `blocked_by` and `location` with their types, and the `add` and `edit` commands list the new flags

#### Scenario: Skill file names the flags
- **WHEN** an agent runs `ot skill`
- **THEN** the text tells it to use `--start`, `--deadline`, `--evening` and `--blocked-by` for planning instead of forcing a due date on every task, and names `--location`

#### Scenario: Anytime follows the parent
- **WHEN** the user runs `ot list --anytime` and the undated subtask "Buy strings" belongs to "Learn the cello", parked in Someday
- **THEN** neither task is printed

### Requirement: Shell completion
`ot completion bash|zsh|fish` SHALL print a completion script for that shell. The script SHALL obtain candidates from the binary itself, so commands, subcommands, aliases, flags and enum values come from the same command table as `ot help` and `ot schema`. Values SHALL be completed where they are known: profile names from the configuration file; project, label and workspace names and open task ids (with their titles as descriptions) from the active profile's server within 2 seconds; `#project` and `@label` words in an `ot add` title. Completion SHALL never write to stderr or into the prompt: without a profile, a token or a reachable server it offers no values and still completes commands and flags. Names containing spaces or shell metacharacters SHALL be inserted correctly quoted. Encrypted values SHALL never be offered, and completion SHALL not store names on disk. Like every command it is an online client: values reflect only what devices have synced to the server.

#### Scenario: Commands and flags come from the command table
- **WHEN** a flag is added to a command's entry in the command table
- **THEN** completion offers it after that command, and a test fails if any command, subcommand or flag of `ot schema` cannot be completed

#### Scenario: Project names with spaces
- **WHEN** the account has a project "Big Project" and the user types `ot add Buy milk --project Bi` and presses Tab in bash
- **THEN** the word becomes `Big\ Project`, and zsh and fish insert it quoted as well

#### Scenario: Offline completion stays quiet
- **WHEN** the server cannot be reached and the user presses Tab after `ot list --project `
- **THEN** no candidates and no error text appear within about 2 seconds, and `ot list --proj` still completes to `--project`

#### Scenario: Scripts are valid
- **WHEN** `ot completion bash`, `ot completion zsh` and `ot completion fish` are run
- **THEN** each prints a script that its shell parses without error, and an unknown shell name exits 2

### Requirement: Import command
`ot import <file>` SHALL upload the file to the server's importer and SHALL be a write command: without `--dry-run` it starts an import job, waits until the job is no longer running and prints its counts (with `--json`, the job); with `--dry-run` it sends only the preview, which writes nothing, and prints the planned import request with the detected format, totals and notes (with `--json`, the dry-run document with the server's preview under `preview`). `--format`, `--existing`, `--duplicates` and `--time-zone` SHALL map to the import options of the same meaning. The target workspace SHALL be the one chosen by `--workspace`, `OPENTODO_WORKSPACE` or the profile's workspace, resolved by name or id like every command; without any choice no workspace option is sent, so the server's default applies (the default workspace, or an own export's own mapping). Like every command it needs the server; an unreachable server exits 4. Read-only mode and read or agent tokens SHALL refuse the import before the file is sent (exit 5), and a server refusal exits 1 with the server's error code.

#### Scenario: Import into Work
- **WHEN** a user runs `ot import todoist.zip --workspace Work`
- **THEN** the job runs with Work as its workspace, the command prints how many items were created, skipped and failed, and exits 0 once the job is done

#### Scenario: Preview only
- **WHEN** a user runs `ot import tasks.csv --dry-run --json --workspace Work`
- **THEN** stdout is the dry-run document with one planned `POST /api/v1/import` naming Work and the preview's totals, nothing is written, and the exit code is 0

#### Scenario: Unknown workspace
- **WHEN** `--workspace` names a workspace the account does not belong to
- **THEN** the command exits 2 listing the available workspaces and sends no file

#### Scenario: Agent token
- **WHEN** the profile's token has the scope `agent`
- **THEN** `ot import` exits 5 with `insufficient_scope` and nothing is sent

#### Scenario: Missing file
- **WHEN** the named file does not exist
- **THEN** the command exits 2 naming the file

### Requirement: Part of the day in the CLI
`ot add` and `ot edit` SHALL accept `--part morning|afternoon|evening|none`, writing the part as OpenSpec `day-parts` pairs it; another value SHALL be a usage error that writes nothing. `ot show` and `--json` output SHALL carry `day_part`. Quick-add parsing in the CLI SHALL follow the user's Day parts preference.

#### Scenario: Set Afternoon
- **WHEN** the user runs `ot edit 8c2a --part afternoon` on an evening task
- **THEN** the task's part is Afternoon and its evening flag is false

#### Scenario: Invalid part
- **WHEN** the user runs `ot add "Stretch" --part night`
- **THEN** the command exits with a usage error and creates nothing

### Requirement: Today limit and logged wins in the CLI
While the user's Today limit is on, `ot today` SHALL print the tasks in the slots, then a "Waiting for a slot" heading with the waiting tasks in fill order (OpenSpec `today-closed-list`); the heading SHALL carry the number of waiting tasks and, when some are due today with a time or have a deadline today, the soonest of them whose time has not passed with its time (or, when every one has passed, "time passed: <title>, <time>" for one and "<n> past their time" for more), followed by those tasks soonest first with their time and "(time passed)" on those whose time is before now (OpenSpec `today-waiting-time-sensitive`, `today-waiting-time-passed`). `--all` SHALL print every task without the heading, and `--json` SHALL carry `waiting_for_slot` on each task, `time_sensitive` on each waiting task and `time_passed` on each time-sensitive waiting task. `ot add --done <title>` SHALL create the task already completed now by the user, in one request, refusing `--repeat` and `--remind` with a usage error. With an agent token, which may not create a task already completed, it SHALL create the task open and complete it in a second request (with an idempotency key K, the second request sends K.done), and the printed task SHALL be the completed one.

#### Scenario: Waiting section
- **WHEN** the limit is 2 and Today has three tasks
- **THEN** `ot today` prints two tasks, then "Waiting for a slot" and the third

#### Scenario: Time-sensitive waiting tasks
- **WHEN** it is 12:00, the limit is 1 and "Send the form" at 16:00 and "Call the school" at 09:00 wait with two other tasks
- **THEN** `ot today` prints "Waiting for a slot · 4 — next: Send the form, 16:00", the two lines 09:00 (with "(time passed)") then 16:00, then the waiting tasks in fill order, and `--json` has `time_sensitive: true` on those two and `time_passed` true on the 09:00 task and false on the 16:00 one

#### Scenario: Every time passed
- **WHEN** it is 12:00, the limit is 1 and the waiting tasks are "Call the school" at 09:00 and "Send the form" at 11:30
- **THEN** the heading reads "Waiting for a slot · 2 — 2 past their time"

#### Scenario: Log a win from the terminal
- **WHEN** the user runs `ot add --done "Fixed the printer"`
- **THEN** the task is created completed, and `ot list --completed` shows it under today

#### Scenario: Win that repeats
- **WHEN** the user runs `ot add --done "Stretch" --repeat "every day"`
- **THEN** the command exits with a usage error and creates nothing

#### Scenario: Win logged with an agent token
- **WHEN** an assistant with a writable agent token runs `ot add --done "Logged by the agent" --json`
- **THEN** the task is created and then completed, the printed task has its completion time, and no request is refused

### Requirement: Task note command
`ot task note <ref>` SHALL print a task's note as Markdown (its projection followed by pending appends), with `--json` carrying the task id, the text, the pending appends and `body_version`. `--set <text>` and `--file <path>` (`-` for standard input) SHALL replace the note through `PATCH /api/v1/tasks/{id}` with `If-Match` set to the version the command read; `--clear` SHALL replace it with empty text the same way; `--append <text>` SHALL add text at the end through `POST /api/v1/tasks/{id}/note/append` without replacing anything. Only one of these options SHALL be accepted per call (otherwise exit 2). Writes honour `--dry-run` and `--read-only`. On an encrypted account the command SHALL decrypt and encrypt with an unlocked profile and otherwise refuse text writes with `encryption_enabled` (exit 5). The CLI is online-only; devices receive the change on their next sync and fold it into the document.

#### Scenario: Read a task's note
- **WHEN** the user runs `ot task note 8c2a` for a task whose note has a heading and a checklist
- **THEN** the heading is printed as a `#` line and the checklist as `- [ ]` lines

#### Scenario: Replace from a file
- **WHEN** the user runs `ot task note 8c2a --file plan.md` and nobody edited the note since the command read it
- **THEN** the task's note becomes the file's text, shown formatted on every device after sync

#### Scenario: Replace after a concurrent edit
- **WHEN** the note was edited in the app between the command's read and its write
- **THEN** the command fails with `body_changed`, exit 1, and the app's edit stays

#### Scenario: Append
- **WHEN** an agent runs `ot task note 8c2a --append "- called, no answer" --json`
- **THEN** the envelope carries the append id, and every device shows the line at the end of the note after sync, with the rest of the note unchanged

#### Scenario: Two options
- **WHEN** the user runs `ot task note 8c2a --set "x" --append "y"`
- **THEN** nothing is sent and the exit code is 2

### Requirement: Time sector flags
`ot add` and `ot edit` SHALL accept `--sector`, with one of these values:
- `this-week`, `next-week`, `this-month`, `next-month`, `this-quarter` or `next-quarter`, resolved on the client with the profile's week start (Monday when unset);
- an absolute period (OpenSpec `time-sectors`);
- `none`, which clears the sector.

`ot list` SHALL accept `--sector` with the same values or `carried` as a filter. The table SHALL append the relative name to the `DUE` cell. `--json` output SHALL carry `sector` on every task, and the `task` schema of `ot schema` SHALL describe it within output version 1. An invalid value SHALL exit with the usage error code, naming the value, and write nothing.

#### Scenario: Add for next week
- **WHEN** the user runs `ot add "Book the venue" --sector next-week` on 2026-10-28
- **THEN** the task is created with the sector `2026-W45`, and `ot list --sector next-week` prints it with `next week` in the DUE cell

#### Scenario: Invalid value
- **WHEN** the user runs `ot edit <id> --sector soon`
- **THEN** the command exits with the usage error code naming `soon` and the task is unchanged

#### Scenario: Schema lists the field
- **WHEN** an agent runs `ot schema --json`
- **THEN** the `task` schema lists `sector` and the `add`, `edit` and `list` commands list `--sector`

### Requirement: Objective commands
The CLI SHALL offer these commands, each calling the objectives routes (OpenSpec `plan-objectives`):
- `ot objectives`: by default the current quarter's and current week's objectives, Monday weeks; filtered with `--quarter`, `--week` or `--period <p>`; `--json` for JSON output;
- `ot objectives add "<title>" --quarter|--week [--next]`;
- `ot objectives done`, `undone`, `edit --title` and `delete` with an `<id>`.

The commands SHALL honour `--dry-run`, read-only mode and the JSON exit codes like every other command, and `ot schema` SHALL describe them. An encrypted title the CLI cannot decrypt SHALL print as `[encrypted]`. A refused limit SHALL exit non-zero with the server's message.

#### Scenario: Add next week's objective
- **WHEN** the user runs `ot objectives add "Draft the talk" --week --next` on 2026-10-28
- **THEN** an objective with the period `2026-W45` is created, and `ot objectives --period 2026-W45` lists it

#### Scenario: Limit reached
- **WHEN** the current week already has five open objectives and the user runs `ot objectives add "One more" --week`
- **THEN** the command exits non-zero with the message for `too_many_objectives`, and nothing is created

### Requirement: Subtasks in the CLI
`ot add` SHALL accept `--parent <ref>`, a task ref (full id or unique id prefix of a live task), and create the task as a subtask of it. Without `--project`, the task SHALL take the parent's project, or the parent's workspace when the parent has no project. A completed parent, or a `--project` that differs from the parent's project, SHALL exit with the usage error code and send nothing.

`ot edit` SHALL accept `--parent <ref>` to make a task a subtask of another task and `--parent none` to bring it back to the top level. When the parent is in another project, the same patch SHALL move the task to that project. A parent the server refuses (deleted, the task itself or one of its descendants) SHALL exit with the server's error and leave the task unchanged.

`ot list` SHALL accept `--parent <ref>` and list only the direct subtasks of that task, in position order, combined with the other list flags.

The writes go through the REST API, so they apply and converge like any other client write. `ot` is online-only, so an unreachable server changes nothing.

#### Scenario: Add a subtask
- **WHEN** the user runs `ot add "Book hotel" --parent 3f2a` and `3f2a` is the open task "Plan trip" in Travel
- **THEN** "Book hotel" is created in Travel with `parent_id` set to "Plan trip"'s id

#### Scenario: Project contradicts the parent
- **WHEN** the user runs `ot add "Book hotel" --parent 3f2a --project Work` and "Plan trip" is in Travel
- **THEN** the command exits with the usage error code and no request is sent

#### Scenario: Move back to the top level
- **WHEN** the user runs `ot edit <hotel-id> --parent none`
- **THEN** "Book hotel" has no parent and is listed at the top level of Travel

#### Scenario: Cycle refused
- **WHEN** the user runs `ot edit 3f2a --parent <hotel-id>` while "Book hotel" is a subtask of "Plan trip"
- **THEN** the command exits with the server's `invalid_input` error and "Plan trip" keeps no parent

#### Scenario: List the subtasks of a task
- **WHEN** the user runs `ot list --parent 3f2a --json`
- **THEN** the output holds the open direct subtasks of "Plan trip" and nothing else

### Requirement: Subtask cascades in the CLI
`ot done`, `ot rm` and `ot edit` SHALL accept `--subtasks`. With it, `ot done` SHALL also complete every open descendant of each task, and `ot rm` SHALL also delete every live descendant. `ot edit` SHALL give every live descendant the task's new project when the edit changes the project. Each descendant SHALL be written with its own request, before the task itself for `done` and `rm` and after it for `edit`. Every write SHALL be listed by `--dry-run`. Without `--subtasks`, the commands SHALL change only the tasks named, as before. `ot rm --subtasks` SHALL ask for confirmation listing every task it deletes.

#### Scenario: Complete a parent and its subtasks
- **WHEN** the user runs `ot done 3f2a --subtasks` and "Plan trip" has two open subtasks and one completed one
- **THEN** the two open subtasks and "Plan trip" are completed and the completed one is unchanged

#### Scenario: Default unchanged
- **WHEN** the user runs `ot done 3f2a` without `--subtasks`
- **THEN** only "Plan trip" is completed

#### Scenario: Dry run of a cascade
- **WHEN** the user runs `ot rm 3f2a --subtasks --dry-run --json`
- **THEN** the plan lists one delete request per descendant and one for "Plan trip", and nothing is deleted

### Requirement: Subtask tree in CLI output
In `ot list --project` and `ot list --inbox`, the table SHALL print each subtask right after its parent, its title indented two spaces per level. A parent's title SHALL be followed by the number of completed and live direct subtasks (`2/5`). A subtask whose parent isn't listed SHALL be printed at the top level. Other views SHALL stay flat, and the `--json` output of `ot list` SHALL keep its order and shape.

`ot task show` SHALL print the parent path and the direct subtasks with their progress. `ot task show --json` SHALL add a `subtasks` array of the live direct subtasks, empty when there are none.

`--parent` SHALL complete open tasks in the shell completion, and `ot schema` SHALL list `--parent` and `--subtasks` on the commands that take them.

#### Scenario: Nested project list
- **WHEN** the user runs `ot list --project Travel` and "Plan trip" has the open subtasks "Book hotel" and "Flights", one of two done
- **THEN** "Plan trip 1/2" is followed by "  Book hotel" and "  Flights"

#### Scenario: Parent not listed
- **WHEN** "Plan trip" is completed and its subtask "Insurance" is open, and the user runs `ot list --project Travel`
- **THEN** "Insurance" is printed at the top level

#### Scenario: Show a parent
- **WHEN** the user runs `ot task show 3f2a --json`
- **THEN** the output holds `task`, `reminders` and `subtasks`, with "Book hotel" and "Flights" in `subtasks`

### Requirement: Assignee in `ot add --natural`
`ot add --natural` SHALL read `&name` as the quick add does: when the line lands in a project (its `#project`, else `--project`) that is shared, the CLI SHALL read that project's members and set `assignee_id` on the created task to the member the token names, removing the token from the title. In the Inbox, in an unshared project, or for a name that fits nobody or several members, the token SHALL stay in the title and no assignee SHALL be sent.

#### Scenario: Assign from the line
- **WHEN** the shared project Flat has the member Vanessa Rossi and the user runs `ot add --natural "Take out the bins tomorrow &van #flat"`
- **THEN** the task "Take out the bins" is created in Flat, due tomorrow, assigned to Vanessa Rossi

#### Scenario: With --project
- **WHEN** the user runs `ot add --natural "Water plants &vanessa" --project Flat`
- **THEN** the task is assigned to Vanessa Rossi

#### Scenario: Nobody to assign
- **WHEN** the user runs `ot add --natural "Bins &vanessa"` (Inbox), with `#home` (not shared), or `ot add --natural "Bins &nobody #flat"`
- **THEN** the task keeps the `&` word in its title and has no assignee

### Requirement: Sub-projects in the CLI
`ot project add <name> --parent <project>` SHALL create the project under an open project named by name, id or unique id prefix, and the new project SHALL follow its parent's workspace. `ot project edit <ref> --parent <project>` SHALL move a project under another open project, placed after its new siblings, and `--parent none` SHALL move it to the top level, keeping its workspace. The CLI SHALL refuse an archived parent, the project itself and one of its own sub-projects with exit code 2 before any write, and the server SHALL check the tree again. The write SHALL be the same `parent_id` change the web app makes, so offline devices converge on it at their next sync like any project change.

#### Scenario: Create a sub-project
- **WHEN** the user runs `ot project add "Website redesign" --parent Work`
- **THEN** the new project's `parent_id` is Work's id and the web app shows it under Work after its next sync

#### Scenario: Move a project
- **WHEN** the user runs `ot project edit "Website redesign" --parent Marketing`, then `ot project edit "Website redesign" --parent none`
- **THEN** the project is first under Marketing, last among its sub-projects, then at the top level in the same workspace

#### Scenario: Under its own sub-project
- **WHEN** the user runs `ot project edit Marketing --parent "Website redesign"` while Website redesign is under Marketing
- **THEN** the command exits with code 2, names the reason and changes nothing

### Requirement: Sections in the CLI
`ot section list --project <ref>` SHALL list the project's sections that are not deleted, in their order, and `--json` SHALL print them as the REST API returns them. `ot section add <name> --project <ref>` SHALL create a section in that project and print its id, with `--dry-run` and `--idempotency-key` like other creates. Both SHALL exit with code 2 without `--project`. `--section <ref>` on `ot add` and `ot edit` SHALL set the task's `section_id` to a section named by its id, a unique id prefix or its name ignoring case, looked up only among the sections of the project the task will be in (the `--project` given, otherwise the task's current project); a name that matches no section there, a name shared by two of its sections, and a task without a project SHALL exit with code 2 before any write, and the dry run SHALL show the resolved `section_id`. `ot edit --section none` SHALL take the task out of its section.

#### Scenario: Place a new task in a section
- **WHEN** the user runs `ot add "Write tests" --project Work --section "to do"` and Work has a section "To do"
- **THEN** the task is created in Work with that section's id as `section_id`

#### Scenario: Section of another project refused
- **WHEN** the user runs `ot edit 3f1d --section Garden` on a task in Work and only the project Home has a section "Garden"
- **THEN** the command exits with code 2, names Work's sections and changes nothing

#### Scenario: Ambiguous section name
- **WHEN** Work has two sections named "Dup" and "dup" and the user runs `ot edit 3f1d --section dup`
- **THEN** the command exits with code 2 and asks for the id
