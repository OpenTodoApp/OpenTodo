# data-import Specification

## Purpose
Defines how data enters OpenTodo from files: the accepted formats and their field mapping, the dry-run preview, duplicate detection, the import job with its limits and per-row error reporting, write-through to the operation log so imports sync everywhere, and undo of a whole import.

## Requirements

### Requirement: Accepted import formats
The server SHALL import the app's own JSON export (`opentodo-export` version 1 and later), CSV with the documented column mapping, and JSON exports of other task managers through named importer profiles. It SHALL also import the export files of these named apps: `todoist-csv`, `todoist-backup`, `ticktick-csv`, `linear-csv`, `things-db`, `google-tasks-json`, `trello-json`, `asana-csv`, `microsoft-todo-json`, `apple-reminders-json`, `anydo-json`, `omnifocus-csv`, `vikunja-export`, `notion-csv`, `super-productivity-json`, `tududi-db` and `ics` (an iCalendar file of tasks). All of them SHALL be documented in `docs/import.md`. The format SHALL be detected from the file content, and the detected format SHALL be shown and overridable before anything is written. A named format SHALL be detected only on a signature distinctive of that app's file, never on a product name alone, so that no file of one format is read as another, and the generic JSON and CSV profiles keep every file they accepted before. A bare CSV file SHALL never be detected as `notion-csv`, but the user MAY choose that format for it.

#### Scenario: Own export is detected
- **WHEN** a file whose top-level document carries `"format":"opentodo-export"` is uploaded for preview
- **THEN** the preview reports the format `opentodo` and the export version, and no profile choice is required

#### Scenario: CSV with documented columns
- **WHEN** a CSV file whose header row contains at least a `title` column is uploaded
- **THEN** the preview reports the format `csv`, lists recognised and ignored columns, and maps `project`, `section`, `parent`, `priority`, `due_date`, `due_time`, `labels`, `description`, `completed_at` and `created_at` when present

#### Scenario: Unrecognised file
- **WHEN** a file matches neither the own export, CSV, nor any importer profile or named app format
- **THEN** the preview is refused with a 400 `unsupported_format` error naming the formats that are supported

#### Scenario: A named app's export is detected
- **WHEN** a Todoist project CSV export is uploaded for preview without choosing a format
- **THEN** the preview reports the format `todoist-csv`, and the user can still choose another format before importing

#### Scenario: Six more apps are detected
- **WHEN** a Google Takeout `Tasks.json`, a Trello board JSON, an Asana project CSV, a Microsoft To Do Graph JSON, an Apple Reminders Shortcut JSON or an Any.do data-request JSON is uploaded for preview without choosing a format
- **THEN** the preview reports `google-tasks-json`, `trello-json`, `asana-csv`, `microsoft-todo-json`, `apple-reminders-json` or `anydo-json` respectively, and the format menu of the import screen lists each of them with the app's name

#### Scenario: Existing fixtures keep their format
- **WHEN** every fixture kept with the tests, including the generic JSON and CSV ones, is detected after the six formats are added
- **THEN** each is reported in the format it was reported in before, and the detection test names any fixture whose format changed

#### Scenario: Five self-hosted and power-user apps are detected
- **WHEN** an OmniFocus CSV export, a Vikunja data export ZIP, a Notion "Markdown & CSV" export ZIP, a Super Productivity backup JSON or a copy of Tududi's SQLite database is uploaded for preview without choosing a format
- **THEN** the preview reports `omnifocus-csv`, `vikunja-export`, `notion-csv`, `super-productivity-json` or `tududi-db` respectively, and every fixture kept with the tests is still reported in the format it was reported in before

#### Scenario: A bare CSV is not taken for Notion
- **WHEN** a CSV file with a `Name` and a `Status` column, not inside a Notion export ZIP, is uploaded for preview
- **THEN** it is reported as `csv` or as the generic profile it matched before, and `notion-csv` is offered in the format menu

#### Scenario: An iCalendar file is detected
- **WHEN** a file that starts with `BEGIN:VCALENDAR` (after white space and a byte order mark) is uploaded for preview without choosing a format
- **THEN** the preview reports the format `ics`, and every other fixture kept with the tests is still reported in the format it was reported in before

### Requirement: Field mapping
Imported rows SHALL map onto the existing entities: projects by case-insensitive name (reusing a live match), subtasks to `parent_id`, labels to `labels`, priority to 1–4 (default 4), due dates to floating `{date, time?}`, completion to `completed_at`, creation to `created_at`, `http(s)` attachment references to link attachments, and recurrence, reminders and sections as below. Parts the model cannot hold SHALL be dropped with a per-row warning, never silently.

#### Scenario: Date-time with zone becomes floating
- **WHEN** a row carries a due date-time with a time zone offset and the user selected a time zone in the preview
- **THEN** the task's due date and time are the wall-clock values of that instant in the selected time zone

#### Scenario: Subtask references its parent
- **WHEN** a row names a parent that is also part of the same file
- **THEN** the imported child task's `parent_id` is the id assigned to the imported parent, whatever the order of rows

#### Scenario: Unsupported attribute dropped with warning
- **WHEN** a row carries an attachment that is not a URL, or a recurrence rule the rule grammar cannot express
- **THEN** the task is still imported and the row is marked with a warning naming the dropped attribute

#### Scenario: Attachment URL kept as a link
- **WHEN** a row carries an attachment given as `https://files.example.com/receipt.pdf` (a bare URL, or an object with a URL and a name)
- **THEN** the task is imported with a link attachment named `receipt.pdf` pointing there, the preview counts it, and the server fetches nothing

### Requirement: Dry-run preview
`POST /api/v1/import/preview` SHALL return, without writing anything, the detected format, totals (including new sections, recurring tasks and reminders), file-level notes, and per-row results: `create`, `update`, `skip` with reason, or `error` with reason and row or source id. Options SHALL include target project, time zone, sections (`section`, `label`, `ignore`), duplicates (`skip`, `import`) and errors (`skip_rows`, `abort`).

#### Scenario: Preview reports per-row outcomes
- **WHEN** a CSV with 100 rows of which 3 have an invalid priority is previewed
- **THEN** the response lists 97 rows as `create`, 3 rows as `error` naming the row number and the invalid value, and totals matching those counts

#### Scenario: Preview counts sections, recurring tasks and reminders
- **WHEN** a file with 2 sections, 3 recurring tasks and 4 reminders on importable tasks is previewed
- **THEN** the totals report 2 new sections, 3 recurring tasks and 4 reminders, and nothing is written

#### Scenario: Preview requires authentication
- **WHEN** a preview request carries no session or bearer token
- **THEN** the response is a 401 `unauthorized` error and the file is not read

#### Scenario: Preview with an oversized file
- **WHEN** the uploaded file exceeds the configured size limit
- **THEN** the response is a 413 `too_large` error naming the limit and no row is processed

### Requirement: Duplicate detection
The importer SHALL detect duplicates in three ways: an own-export row whose id already exists is an `update` (when the user chose to overwrite) or a `skip`; a row whose source id was recorded by an earlier import of the same profile for this user is a `skip`; and a row whose normalised title, project and due date match an existing open task is flagged `possible_duplicate` and skipped unless the user chose to import duplicates.

#### Scenario: Re-importing the same foreign file
- **WHEN** a user imports a foreign export, then previews the same file again
- **THEN** every row previously imported is reported as `skip` with reason `already_imported` and nothing is created on commit

#### Scenario: Round trip preserves ids
- **WHEN** an own export is imported into an empty account
- **THEN** every project and task is recreated with its original id, fields, completion state and tombstones, and a fresh export of the account is equivalent to the imported file

### Requirement: Import job writes through the operation log
`POST /api/v1/import` SHALL start a job and return 202 with its id; `GET /api/v1/import/jobs` and `GET /api/v1/import/jobs/{id}` SHALL report status (`running`, `done`, `failed`), counts and per-row errors. Every created or changed field SHALL be written as operations stamped with server time and the device id `import`, so devices receive imported data on their next sync under the usual last-writer-wins rules. Source `created_at` and `completed_at` are field values, not operation timestamps.

#### Scenario: Imported data reaches every device
- **WHEN** an import job finishes and a device that was offline during the import comes back and syncs
- **THEN** the device receives the imported projects and tasks as ordinary operations and shows them

#### Scenario: Concurrent edit converges
- **WHEN** an own-export import overwrites a task's title while another device changed the same title offline after the import ran
- **THEN** after sync every device shows the device's later title, because its timestamp is greater

#### Scenario: Job start rejected for invalid options
- **WHEN** the request names a target project that does not belong to the user or an unknown time zone
- **THEN** the response is a 400 `invalid_input` error and no job is created

#### Scenario: Job routes require authentication
- **WHEN** any `/api/v1/import/*` route is requested without credentials
- **THEN** the response is a 401 `unauthorized` error

### Requirement: Limits and per-row errors
The server SHALL refuse files larger than the configured limit (default 20 MB, optional `OPENTODO_IMPORT_MAX_MB`) and files with more than 50,000 rows, SHALL process at most one import job per user at a time, and SHALL never abort a whole job because of one bad row unless the user chose `abort`. Errors SHALL be reported per row with the row number or source id and a reason.

#### Scenario: Skip bad rows by default
- **WHEN** a job runs with `skip_rows` and 5 of 1,000 rows are invalid
- **THEN** 995 tasks are created, the job ends `done` with 5 errors listed, and no partial task exists for the bad rows

#### Scenario: Abort on error
- **WHEN** a job runs with `abort` and a row is invalid
- **THEN** no operation is written, the job ends `failed` naming the first bad row, and the account is unchanged

#### Scenario: Second job while one runs
- **WHEN** a user starts an import while another of theirs is still running
- **THEN** the response is a 409 `conflict` error naming the running job

### Requirement: Undo an import
`POST /api/v1/import/jobs/{id}/undo` SHALL soft-delete every entity the job created (projects, tasks, labels, sections, reminders, views and attachments) by writing tombstone operations, SHALL leave entities the job only updated untouched, SHALL move the user's other open tasks out of undone projects and sections, and SHALL mark the job `undone`. Undo SHALL be idempotent.

#### Scenario: Undo removes created items everywhere
- **WHEN** a user undoes a finished job that created 200 tasks, 4 projects, 3 sections, 5 reminders and 6 attachments
- **THEN** those entities carry `deleted_at`, disappear from every view, remain in the export, other devices hide them after their next sync, and the attachments' files follow the removal retention

#### Scenario: Undo of another user's job
- **WHEN** a user requests undo for a job id that belongs to a different account
- **THEN** the response is a 404 `not_found` error and nothing changes

### Requirement: Import screen
Settings SHALL offer an Import section with a file picker, the detected format and options, the preview table with per-row outcomes, a commit action, and a list of past jobs with their summary and an undo action. Every step SHALL be reachable with the keyboard. Because import runs on the server, the screen SHALL state that a connection is required and SHALL disable the picker while offline; past job summaries SHALL remain readable from the last fetched state.

#### Scenario: Import from settings
- **WHEN** the user picks a CSV file, reviews the preview and confirms
- **THEN** the job starts, its progress is shown until done, and the imported tasks appear in their views without a page reload

#### Scenario: Offline
- **WHEN** the user opens the Import section without a network connection
- **THEN** the screen explains that import needs a connection, the file picker is disabled, and the previously loaded job list is still visible

### Requirement: Own export completeness
Importing an own export SHALL also recreate its sections, reminders, saved views, attachments and time entries with their original ids, store recurrence canonical and carry every other schema field, and SHALL place every project, label, view and task in a workspace: an exported workspace the importing account owns (matched by id, then by name ignoring case) keeps its items; any other exported workspace is created for the importing account when it was the exporter's own and the account has room under its workspace limit, and otherwise its items go to the importing account's default workspace with a note naming the workspace. Members and groups are never imported; the preview notes their count. Time entries whose `user_id` is not the importing account SHALL be dropped with a warning that counts them, like another account as assignee; a running entry SHALL be imported as it is. File attachments SHALL come with their bytes from the ZIP export, within the account's limits, and be counted in a note for the JSON export alone. A file whose id already names a file stored on the server SHALL be linked only when the importing account itself sees that attachment, uploaded, with the same size and digest, and the stored bytes match; otherwise the row SHALL be refused with an error on its row, and the stored file and every other account's attachment stay unchanged. Comments whose `author_id` is the importing account SHALL be imported with their original ids, body, mentions, times and deletion state, through the op log as that account: mentions are filtered to current members of the task's project at receipt like any comment's, only the importing account's own reactions are kept, a reply whose parent comment is neither imported, nor in the account, nor left for a second import past the cap becomes a top-level comment, a comment whose task is neither in the file nor in the account is an error on its row, and a comment whose id the account already has is skipped like any existing entity, so a second import creates no duplicate. A guest's reply through a task page SHALL be imported only when that page of the same task is the importing account's; one the account already has is skipped as existing. Comments of other accounts, and guest replies without such a page, SHALL NOT be imported; whenever a comment is imported or skipped as another person's, the preview notes both counts in one note ("12 comments imported, 3 by other people not imported"). An import SHALL create at most 5,000 comments; the rest are skipped with a note, and importing the file again brings them. An attachment SHALL keep its `comment_id` when that comment is imported or already in the account on the attachment's task by the importing account, and lose it otherwise. Another account as assignee SHALL be dropped with a warning. Writes are ops.

#### Scenario: Round trip keeps sections, series and reminders
- **WHEN** an export holding sections, a recurring task with occurrence records and future reminders is imported into an empty account
- **THEN** a fresh export of that account lists the same sections, tasks (with `section_id`, `recurrence`, `series_id`), reminders and views as the file

#### Scenario: Other people's comments are reported
- **WHEN** an export with 12 comments, all by other accounts, is previewed
- **THEN** the preview carries the note "0 comments imported, 12 by other people not imported", and no comment is written

#### Scenario: Own comments come back
- **WHEN** an export with 12 comments by the importing account (one a deleted comment, one with the account's thumbs-up) and 3 comments by other members is imported into the same account after the comments were purged
- **THEN** the 12 comments exist with their ids, bodies, threads, times, deletion state and the account's reaction, the 3 others are not written, and the preview notes "11 comments imported, 3 by other people not imported"

#### Scenario: Reply to another person's comment
- **WHEN** the importing account's reply answers a comment by another member that is not imported and not in the account
- **THEN** the reply is imported as a top-level comment of its task

#### Scenario: Reactions of other accounts
- **WHEN** an own comment carries reactions by the importing account and by two other members
- **THEN** only the importing account's reactions are written

#### Scenario: Importing the same file again
- **WHEN** an export whose comments were imported is imported again
- **THEN** every comment row is skipped as already existing and no comment is written twice

#### Scenario: Guest reply without its page
- **WHEN** an export holds a guest's reply through a task page that is not one of the importing account's pages for that task
- **THEN** the reply is not written and is counted among the comments by other people

#### Scenario: Attachment on an imported comment
- **WHEN** an export holds a link attachment on an own comment of the same task
- **THEN** the attachment keeps its `comment_id`, and an attachment on another person's comment is imported with `comment_id` null

#### Scenario: Offline device receives the restored data
- **WHEN** the import finishes while a device of the account is offline and the device later syncs
- **THEN** it receives the sections, reminders and recurring tasks as ordinary operations and converges under last-writer-wins

#### Scenario: An attachment id of another account
- **WHEN** a ZIP export is imported whose file attachment has the id of an uploaded file in another account's private task
- **THEN** that row is refused with an error stating another file with this id is stored on this server, the importing account sees no attachment with that id, and the other account's file is unchanged

#### Scenario: ZIP export restores files
- **WHEN** a ZIP export holding 5 attachment files is imported into an empty account
- **THEN** the 5 attachments exist with their original ids, names and bytes, are uploaded (devices can open them after sync), and a file over the per-file limit or beyond the quota is reported on its row and skipped

#### Scenario: JSON export alone
- **WHEN** the JSON export of an account with 5 file attachments and 2 link attachments is imported
- **THEN** the 2 link attachments are recreated, the preview notes that 5 files need the ZIP export, and no file attachment is written

#### Scenario: Round trip keeps time entries
- **WHEN** an export holding 40 time entries of the exporting account (one deleted) and 3 entries another member wrote on a shared task is imported into an empty account
- **THEN** a fresh export lists the 40 entries with their ids, times, notes and deletion state under the importing account's `user_id`, the preview counts them as "time entries" and warns that 3 entries of another account were dropped, and the row chips read the same tracked totals once a device syncs

#### Scenario: Workspaces restored
- **WHEN** an export with the workspaces "Personal" (default) and "Work" (owned by the exporter, with two members) is imported into a fresh account
- **THEN** the default workspace's items go to the importing account's default workspace, a "Work" workspace is created with the account as its only member, Work's projects, labels and views carry its new id, and the preview notes that 2 members are not imported

#### Scenario: Workspace the account cannot create
- **WHEN** the export holds a workspace the exporter was only a member of, or the importing account already owns 20 workspaces
- **THEN** that workspace's items are imported into the default workspace and the preview notes the workspace by name

### Requirement: Own export restores custom fields
Importing an own export SHALL recreate its custom field definitions with their original ids and deletion state and restore every task's `fields` values, values of deleted or foreign definitions included (OpenSpec `custom-fields`). The preview SHALL count the live definitions it creates as "fields". Devices SHALL receive the definitions and values as ordinary operations.

#### Scenario: Round trip keeps fields
- **WHEN** an export holding two field definitions (one deleted) and tasks with values is imported into an empty account
- **THEN** a fresh export lists the same definitions with their ids and deletion state and the same `fields` values on the tasks, and the preview counts the definitions as "fields"

### Requirement: Imported reminders
Reminders SHALL be imported with their task only. Own-export delivery and dismissal state SHALL be kept. A live reminder whose firing time has passed with no delivery or dismissal for that firing SHALL be imported dismissed at import time, with a warning, so no stale notification is pushed. Other formats SHALL map absolute instants and minutes before the due time; location reminders SHALL be dropped with a warning.

#### Scenario: Past reminder imported dismissed
- **WHEN** an imported reminder's firing time lies before the import and it was neither delivered nor dismissed
- **THEN** it is created with `dismissed_at` set to the import time, the row carries a warning, and no notification is sent

#### Scenario: Relative reminder from another format
- **WHEN** a task due 2026-11-02 at 10:00 carries a reminder 30 minutes before and the user chose Europe/Rome
- **THEN** a relative reminder with `offset_minutes` -30 and `fire_at` 09:30 Rome time on that date is created for the imported task

#### Scenario: Re-import does not duplicate reminders
- **WHEN** the same foreign file is imported again
- **THEN** its tasks are skipped as `already_imported` and no further reminder is created

### Requirement: Recurrence from other formats
Recurrence strings in other formats SHALL become rules when the rule grammar can express them: the grammar itself, RRULEs, the common spellings and structured frequency objects listed in `docs/import.md`. A recurring task without a due date SHALL get the rule's first date from today. Anything else SHALL be a row warning in the preview and the task imported without a rule.

#### Scenario: Common spelling becomes a rule
- **WHEN** a row due on a Tuesday at 16:00 carries the recurrence `every tue 4pm`
- **THEN** the task is created with the rule `every tuesday`, keeps its due date and time, and is counted as recurring in the preview

#### Scenario: RRULE becomes a rule
- **WHEN** a row carries `RRULE:FREQ=WEEKLY;INTERVAL=2`
- **THEN** the task is created with the rule `every 2 weeks`

#### Scenario: Unsupported recurrence is reported
- **WHEN** a row carries the recurrence `every 3 hours`
- **THEN** the preview row shows a warning naming the unsupported recurrence and the task is imported without a rule

### Requirement: Sections from other formats
With `sections: section` (the default), a row's section SHALL be matched by name, ignoring case, among the live sections of the task's project, or created once in that project; sections listed by the file SHALL be created even when empty. A task without a project SHALL get its section as a label, with a warning. `label` and `ignore` SHALL keep their behaviour.

#### Scenario: Section created in the task's project
- **WHEN** two rows of project Work name section `Q4` and the account has no such section
- **THEN** one section `Q4` is created in Work and both tasks carry its id in `section_id`

#### Scenario: Existing section reused
- **WHEN** a row names section `backlog` for a project that already has a live section `Backlog`
- **THEN** no section is created and the task is placed in the existing one

#### Scenario: Inbox task with a section
- **WHEN** a row without a project names a section and no target project is chosen
- **THEN** the task is imported into the Inbox with the section name as a label and a warning

### Requirement: Imported deadlines
A deadline in an imported file SHALL become the task's `deadline`, written as an operation like every imported field: the Todoist `DEADLINE` column, the Things to-do `deadline`, the generic JSON `deadline` key and a CSV `deadline` column (`YYYY-MM-DD`). A deadline with a time of day SHALL keep the date and drop the time with a row warning. The own export SHALL round-trip the field, and the preview SHALL count rows with a deadline.

#### Scenario: Todoist deadline
- **WHEN** a Todoist backup task has `DEADLINE` `21 Okt.` with deadline language `de`, exported in 2026
- **THEN** the task is imported with the deadline `2026-10-21` and no warning about it

#### Scenario: Things deadline
- **WHEN** a Things to-do has a start date of 2026-11-02 and a deadline of 2026-11-30
- **THEN** the task is due 2026-11-02 with the deadline `2026-11-30`, its description carries no "Deadline:" line and the row has no deadline warning

#### Scenario: Generic JSON with both keys
- **WHEN** a generic JSON item carries `"due": "2026-11-02"` and `"deadline": "2026-11-06T17:00:00Z"`
- **THEN** the task is due 2026-11-02 with the deadline `2026-11-06` and a warning that the deadline's time was dropped

#### Scenario: CSV column
- **WHEN** a CSV row has `deadline` `2026-11-06` and an empty `due_date`
- **THEN** the task has no due date and the deadline `2026-11-06`, and `deadline` is listed among the recognised columns

#### Scenario: Invalid deadline in a row
- **WHEN** a CSV row has `deadline` `next friday`
- **THEN** the row is reported as an error naming the value, and with `skip_rows` the other rows are still imported

#### Scenario: Own export round trip
- **WHEN** an export holding tasks with deadlines is imported into an empty account while a device of that account is offline
- **THEN** a fresh export lists the same deadlines, and the device receives them as ordinary operations on its next sync

### Requirement: Imported start dates, Someday and evening
An imported Someday state SHALL become `start` `someday`, a start date the `start` date, and an evening mark `evening`, written as operations like every imported field: Things `start` 2 (Someday) and `startBucket` 1 (This Evening), and the CSV columns `start` (`YYYY-MM-DD` or `someday`) and `evening` (`true`/`false`). A row that is both parked and dated SHALL keep the date and drop Someday with a warning. The own export SHALL round-trip both fields.

#### Scenario: Things Someday to-do
- **WHEN** a Things to-do has `start` 2 and no start date
- **THEN** the task is imported parked, with no due date and no warning about Someday

#### Scenario: Things evening to-do
- **WHEN** a Things to-do has `startBucket` 1 and a start date of 2026-10-21
- **THEN** the task is due 2026-10-21 with the evening flag set and no warning about This Evening

#### Scenario: CSV columns
- **WHEN** a CSV row has `start` `someday` and another has `start` `2026-11-03` with `evening` `true`
- **THEN** the first task is parked, the second has the start `2026-11-03` and the evening flag, and both columns are listed as recognised

#### Scenario: Parked and dated row
- **WHEN** a CSV row has `start` `someday` and `due_date` `2026-11-03`
- **THEN** the task is imported due 2026-11-03 and not parked, with a warning that Someday was dropped

#### Scenario: Own export round trip
- **WHEN** an export holding parked, deferred and evening tasks is imported into an empty account while a device of that account is offline
- **THEN** a fresh export lists the same `start` and `evening` values, and the device receives them as ordinary operations on its next sync

### Requirement: Dependencies from imported files
An own export SHALL round-trip `blocked_by` with the original ids. A format that carries blocking relations between rows of the same file SHALL map them onto `blocked_by` of the imported tasks, written after every task of the job exists so no reference is refused; a relation to a row outside the file, or one that would close a cycle, SHALL be dropped with a per-row warning. Undo of the job SHALL leave no dangling blocker visible.

#### Scenario: Own export round trip
- **WHEN** an export in which "Book flights" is blocked by "Confirm dates" is imported into an empty account
- **THEN** the imported "Book flights" is blocked by the imported "Confirm dates", and a fresh export lists the same `blocked_by`

#### Scenario: Relation to a row outside the file
- **WHEN** a row names a blocking relation to an identifier that is not in the file
- **THEN** the task is imported without that blocker and the preview row carries a warning naming the relation

#### Scenario: Offline device converges
- **WHEN** the import finishes while a device is offline and it later syncs
- **THEN** it receives the `blocked_by` operations like any other and shows the same blocked tasks

### Requirement: Template files in the importer
An own-export file that carries a top-level `template` object SHALL import like any own export: ids kept, existing ids skipped as `exists`, dates as written, the optional `template` key ignored for the data. The preview SHALL report that the file is a template and that "From a template" in the sidebar creates a fresh copy with shifted dates, so a user who wants a reusable copy is not sent through the importer twice.

#### Scenario: Template previewed in the importer
- **WHEN** a file with `format: "opentodo-export"` and `template.day` is uploaded for preview
- **THEN** the preview reports the format `opentodo`, lists its rows as `create`, and carries a note that the file is a template and where to start it as a new project

#### Scenario: Imported twice
- **WHEN** the same template file is imported a second time through the Import screen
- **THEN** every row is skipped with reason `exists` and nothing is created

#### Scenario: Unauthenticated preview
- **WHEN** a request without credentials posts a template file to the preview route
- **THEN** the response is 401 `unauthorized` and nothing is read

### Requirement: Project descriptions from other formats
When a JSON import format carries projects with a description (`description`, `notes` or `note` on a project object), the importer SHALL set the created project's `description` to that text. A project matched by name and reused SHALL keep its existing description. The description SHALL be written as an ordinary operation of the import job, so devices receive it on their next sync and a device that later opens the project folds it into the project's note document.

#### Scenario: New project with a description
- **WHEN** a `json-generic` file lists a project `{"name": "Trip", "description": "Flights booked, hotel pending"}` and the account has no project named Trip
- **THEN** the preview shows the project row as `create` and the imported project's description is "Flights booked, hotel pending"

#### Scenario: Existing project keeps its note
- **WHEN** the same file is imported into an account that already has a live project named "trip" with its own note
- **THEN** the project is reused, its note is unchanged, and no description operation is written for it

#### Scenario: Undo removes the description with the project
- **WHEN** the import that created "Trip" is undone
- **THEN** the project and its description are removed as one import, leaving nothing behind

### Requirement: ZIP archives of exports
The server SHALL accept a ZIP archive whose entries are files of one supported format and import them as one job, one preview and one undo. It SHALL refuse an archive with more than 1,000 entries, an uncompressed total above ten times the upload limit, or entries of mixed formats, with a 400 error naming the reason, before writing anything. Entries that are not data files (folders, hidden system files) SHALL be ignored.

#### Scenario: Todoist backup
- **WHEN** the user uploads a Todoist backup ZIP containing one CSV per project
- **THEN** the preview reports `todoist-backup`, lists every project with its tasks, and committing creates them in one job that a single undo removes

#### Scenario: Oversized archive
- **WHEN** an uploaded ZIP would expand beyond ten times the upload limit
- **THEN** the preview is refused with a 400 error stating the archive is too large when unpacked, and nothing is written

#### Scenario: Unauthenticated upload
- **WHEN** a ZIP is posted to the preview route without a session or token
- **THEN** the server answers 401 and does not read the archive

### Requirement: Todoist structure
A Todoist export SHALL map each project file to a project, section rows to sections, and task rows to tasks nested by their indent level into subtasks. Note rows SHALL become comments on the task right above them ("Todoist notes as comments").

#### Scenario: Nested tasks and sections
- **WHEN** a Todoist CSV contains a section row followed by a task at indent 1 and a task at indent 2
- **THEN** the first task is in that section and the second is its subtask

#### Scenario: Board projects stay boards
- **WHEN** a Todoist project file's meta row says `view_style=board` and the import is committed from the web app
- **THEN** that project opens as a board on the importing device, and other devices keep their own choice

### Requirement: Todoist attributes
A Todoist task SHALL keep the priority level the user saw in Todoist (Todoist's highest becomes p1), its labels written in the content and its description. Responsible people other than the importing user SHALL be dropped with a warning.

#### Scenario: Priority as the user saw it
- **WHEN** a task was shown as priority 1 (red) in Todoist
- **THEN** it is imported with priority p1

### Requirement: Todoist dates
A Todoist date string SHALL become the task's due date. Date strings are written in the language named by the row (for example `21 Okt.` in German) and may omit the year, which SHALL be taken from the export date. Every bundled language SHALL be read with its accented letters as written (for example `12 października` in Polish or `3 Şubat` in Turkish), folded as the quick-add vocabulary folds them on the device. Recurring strings SHALL become recurrence rules where the rule grammar can express them, keeping the rule's time of day (`at 11:30am`) as the due time, a `starting` date as its first date, Todoist's `every!` as `after completion` where the grammar allows it, and a day of the month with an interval (`every 3 months on the 15th`) as the interval from the next such day. A string that cannot be read SHALL leave the task without a due date and add a warning quoting it.

#### Scenario: Localised date without a year
- **WHEN** a backup exported on 2026-09-19 has a task dated `21 Okt.` with date language `de`
- **THEN** the task is due on 2026-10-21

#### Scenario: Accented Polish date
- **WHEN** a backup exported on 2026-09-19 has a task dated `12 października` with date language `pl`, and another dated `dziś`
- **THEN** the first task is due on 2026-10-12 and the second on 2026-09-19, with no warning

#### Scenario: Recurring date string
- **WHEN** a task's date is `every monday`
- **THEN** it is imported as a recurring task with the rule `every monday` and its next Monday as due date

#### Scenario: A rule's time and start
- **WHEN** on Thursday 2026-12-31 a task's date is `every 2 fridays at 11:30am`, and another's is `every 2 weeks starting Jan 5`
- **THEN** the first repeats every 2 weeks on Friday, due 2027-01-01 at 11:30, and the second every 2 weeks, due 2027-01-05

### Requirement: TickTick structure
A TickTick CSV backup SHALL be recognised despite the preamble before its header, whose quoted values may span several lines. Lists SHALL become projects with folders as parent projects, the board column name SHALL become the section, and checklist items SHALL become subtasks. Each checklist item SHALL become its own subtask, also when several items share a line of the file. Text of a checklist task that belongs to no item SHALL be the task's description. The items of a completed or abandoned task SHALL be imported completed, at the task's completion time. The import SHALL write these tasks through the operation log like every other import, so offline devices receive them on their next sync and converge.

#### Scenario: Checklist becomes subtasks
- **WHEN** a TickTick task is a checklist with three items, one checked
- **THEN** it is imported with three subtasks, one of them completed

#### Scenario: Description above a checklist
- **WHEN** a TickTick checklist task holds two lines of text and then four items on one line
- **THEN** it is imported with the two lines as its description and four subtasks

#### Scenario: Items of a completed checklist
- **WHEN** a completed TickTick task has a checklist with unchecked items
- **THEN** its subtasks are imported completed and none of them shows as open work

#### Scenario: Folder and list
- **WHEN** a list "Groceries" sits in the folder "Home"
- **THEN** the project "Groceries" is created as a sub-project of "Home"

### Requirement: TickTick attributes
A TickTick task SHALL keep its tags as labels, its content as the description, its priority (high, medium, low, none) as p1, p2, p3, p4, its due date and time as a floating due date using the export's time zone, its repeat rule as recurrence where expressible, and its completed status and time. Abandoned tasks SHALL be imported completed with the label `canceled`.

#### Scenario: High priority with a repeat rule
- **WHEN** a TickTick task has high priority and the repeat rule `FREQ=WEEKLY;BYDAY=MO`
- **THEN** it is imported with priority p1 and the rule `every monday`

### Requirement: Linear structure
A Linear CSV export SHALL put each issue in its Linear project, or in a project named after its team when it has none. The workflow status SHALL become a section of that project, so the board shows the same columns, and the parent issue SHALL become the parent task.

#### Scenario: Statuses become board columns
- **WHEN** a Linear project has issues in `Todo`, `In Progress` and `In Review`
- **THEN** the imported project has those three sections, each holding its issues, and switching the project to the board shows them as columns

### Requirement: Linear attributes
A Linear issue SHALL be completed when it was completed or canceled, with canceled ones labelled `canceled`. Its priority (urgent, high, medium, low, none) SHALL map to p1, p2, p3, p4, p4. Labels, the due date and the Markdown description SHALL be kept, the description starting with the issue identifier, and the identifier SHALL also become the task's origin `{kind: "issue", provider: "linear", id: <identifier>}` without a URL, since the export carries none. An issue assigned to the importing user's email address SHALL stay assigned to them. An estimate SHALL become the value of a number field named "Estimate" on the issue's project, created by the import when the project has no number field of that name (see "Imported custom fields"). Cycles, milestones, relations other than "Blocked by", and other assignees SHALL be dropped with a warning.

#### Scenario: Canceled issue
- **WHEN** an issue's status is canceled
- **THEN** it is imported completed, with the label `canceled`

#### Scenario: Identifier kept
- **WHEN** issue `ENG-123` is imported
- **THEN** its description starts with `ENG-123` and its origin is `{kind: "issue", provider: "linear", id: "ENG-123"}`, shown as a chip reading "ENG-123" without a link

#### Scenario: Estimate becomes a field value
- **WHEN** a Linear CSV has issues with `Estimate` 3 and 5 in project "Launch", which has no field named "Estimate"
- **THEN** the preview counts one field definition to create, the import creates a number field "Estimate" on "Launch" and the two tasks carry the values 3 and 5, with no estimate warning

#### Scenario: Estimate field already exists
- **WHEN** the project the issues go to already has a number field named "Estimate"
- **THEN** no definition is created and the values are written to the existing field

### Requirement: Things database
The server SHALL accept the `main.sqlite` file of a Things 3 database, alone or inside a ZIP of the `Things Database.thingsdatabase` folder, and `docs/import.md` SHALL explain how to copy it with Things closed. The file SHALL be opened read-only, only Things' known tables SHALL be read, it SHALL be deleted after the preview or import, and a file that is not a Things database of a supported schema version SHALL be refused with a 400 error naming the reason. Because the file is untrusted input, the server SHALL NOT run expressions stored in it: a file whose Things tables are virtual tables or have generated columns SHALL be refused with a 400 error before any row is read, a value longer than 1 MB SHALL end the read with a 400 error, and reading SHALL stop after 30 seconds. In every refusal nothing is written.

#### Scenario: Copy of the database
- **WHEN** the user uploads `main.sqlite` copied from Things with the app closed
- **THEN** the preview reports `things-db` and lists the areas, projects, headings and to-dos

#### Scenario: Some other SQLite file
- **WHEN** the user uploads a SQLite file without Things' tables
- **THEN** the preview is refused with a 400 error stating it is not a Things database, and nothing is written

#### Scenario: A table that computes its values
- **WHEN** the user uploads a SQLite file with Things' tables in which `TMTag` has a generated column
- **THEN** the preview is refused with a 400 error stating it is not a Things database because `TMTag` has generated columns, the column's expression never runs, and nothing is written

#### Scenario: An oversized value
- **WHEN** the user uploads a Things database in which one to-do's notes are longer than 1 MB
- **THEN** the preview is refused with a 400 error, and nothing is written

### Requirement: Things structure
A Things database SHALL map areas to parent projects, projects to projects, headings to sections, to-dos to tasks, checklist items to subtasks, tags to labels and notes to the description. A completed or canceled project SHALL become an archived project, with a warning. Trashed items SHALL be skipped.

#### Scenario: Area with a project and headings
- **WHEN** a Things area "Work" holds a project "Launch" with headings "Prepare" and "Ship"
- **THEN** the project "Launch" is a sub-project of "Work" with sections "Prepare" and "Ship"

### Requirement: Things dates
A Things to-do's start ("when") date SHALL become its due date, repeating to-dos SHALL become recurring tasks where expressible, and completed or canceled items SHALL be completed tasks. A deadline SHALL become the task's deadline (OpenSpec change `deadlines`). Someday SHALL park the task and This Evening SHALL set its evening flag (OpenSpec change `someday-and-evening`).

#### Scenario: Deadline imported
- **WHEN** a to-do has a deadline of 2026-11-30
- **THEN** the task's deadline is 2026-11-30, its description has no "Deadline:" line and the row has no deadline warning

### Requirement: Named formats are verified against real exports
Each named app format SHALL be tested against at least one export file produced by that app from a real account, stripped of personal data and kept with the tests. For an app that has no export of its own (Microsoft To Do, Apple Reminders, Any.do), the file SHALL be one produced from a real account by the exact script, Shortcut or data request the switch guide describes, and `docs/import.md` SHALL say so next to the format. A change to a format's detection or mapping SHALL keep every such file importing with the same rows, warnings and errors unless the change states the difference.

#### Scenario: Regression on a real file
- **WHEN** a contributor changes the Todoist mapping so that a fixture's subtask becomes a top-level task
- **THEN** the importer tests fail and name the fixture and the row

#### Scenario: Scripted export is pinned like a built-in one
- **WHEN** a contributor changes how `microsoft-todo-json` reads `dueDateTime`
- **THEN** the golden preview of the sanitised file produced by the guide's script fails until the golden is updated with the stated difference

### Requirement: Imported origins
A task imported from a Todoist, Things, TickTick, Google Tasks, Trello, Asana, Microsoft To Do, Apple Reminders or Any.do export SHALL carry the origin `{kind: "import", provider: <profile name>, id: <source id>}`, the same source id the importer records for duplicate detection, without a URL, the provider being the profile's short name (`todoist`, `things`, `ticktick`, `google-tasks`, `trello`, `asana`, `microsoft-todo`, `apple-reminders`, `anydo`). A Trello card SHALL carry its `shortUrl` as the origin's URL, since the export provides one. A task from a generic CSV or JSON file SHALL carry none. An own export SHALL carry each task's `origin` and the import of an own export SHALL restore it unchanged, so the round trip is equivalent. Origins are written in the import's operations, like every other field. The source id is the importer's key, not something to read: wherever the app or the `ot` CLI shows an imported origin it SHALL read as the app it came from ("Todoist", "Imported from Todoist"), never as the id.

#### Scenario: TickTick task keeps its id
- **WHEN** a TickTick row with `taskId` `6f1a…` is imported
- **THEN** the task's origin is `{kind: "import", provider: "ticktick", id: "6f1a…"}` and `origin: ticktick` lists it

#### Scenario: Things item keeps its uuid
- **WHEN** a Things to-do with uuid `A1B2…` is imported
- **THEN** the task's origin is `{kind: "import", provider: "things", id: "A1B2…"}`

#### Scenario: Trello card keeps its link
- **WHEN** a Trello card with id `5f3a…` and `shortUrl` `https://trello.com/c/AbCd1234` is imported
- **THEN** the task's origin is `{kind: "import", provider: "trello", id: "5f3a…", url: "https://trello.com/c/AbCd1234"}` and the origin's icon in the row opens the card, named "Imported from Trello"

#### Scenario: Google task keeps its id
- **WHEN** a Google Tasks item with `id` `MTIz…` is imported twice
- **THEN** the first import gives it the origin `{kind: "import", provider: "google-tasks", id: "MTIz…"}` and the second preview reports it as `skip` with reason `already_imported`

#### Scenario: Round trip keeps origins
- **WHEN** an export holding a task captured from a page, a task from email and an imported issue is imported into an empty account
- **THEN** a fresh export lists the three tasks with the same `origin` values as the file

#### Scenario: Generic file has none
- **WHEN** a generic CSV with a `title` column is imported
- **THEN** the created tasks have no origin, and the preview shows no origin column

#### Scenario: Offline device receives origins
- **WHEN** the import finishes while a device is offline and the device later syncs
- **THEN** the imported tasks arrive with their origins as ordinary operations and that device shows them in the tasks' details and panel

#### Scenario: A Todoist import reads as Todoist
- **WHEN** a task imported from Todoist has the origin `{kind: "import", provider: "todoist", id: "dfc92cb10aed05a4:1"}`
- **THEN** its panel and history read "Imported from Todoist", the command palette's line for it reads "Imported from Todoist", `ot list` shows "Todoist" in its origin column, and "dfc92cb10aed05a4:1" appears in none of them

### Requirement: Imported custom fields
A named format whose rows carry typed values beyond the task model (Linear estimates, Asana custom field columns, Trello custom field items) SHALL import them as custom field values of the task's project: for each named value the import SHALL reuse the project's live field definition of that name and type when it exists, or create one (number for numbers, text for text, choice for a single-select value with the options the file shows, checkbox for booleans, date for a date) as part of the same job, so that undoing the import removes the definitions it created and nothing else. A value whose type does not match an existing definition of that name SHALL be dropped with a row warning naming the field. The preview SHALL count the definitions to create under `fields`. A project at its limit of definitions SHALL get no new definition and the row a warning. Tasks that end in the Inbox or in an existing project of another member SHALL receive no field values (a warning names them), since fields belong to a project. Definitions and values are written as operations in the import, applied on the server and reaching every device by sync, like every other imported entity.

#### Scenario: Asana number column
- **WHEN** an Asana CSV has a column "Effort" with the values 2 and 3.5 on two tasks of project "Website"
- **THEN** the import creates a number field "Effort" on "Website" and writes 2 and 3.5 to the two tasks, and the preview counted one definition

#### Scenario: Single-select column becomes a choice
- **WHEN** an Asana CSV column "Stage" holds the values `Draft`, `Review` and `Draft`
- **THEN** the import creates a choice field "Stage" with the options `Draft` and `Review` in first-seen order and writes each task's value

#### Scenario: Existing field of another type
- **WHEN** project "Website" already has a text field "Effort" and the file carries numbers under "Effort"
- **THEN** no definition is created, the values are dropped, and each row warns that "Effort" exists with another type

#### Scenario: Definition limit reached
- **WHEN** the target project already has 30 live field definitions and the file carries a new column
- **THEN** the rows warn that the field cannot be created, the tasks are still imported without that value, and no definition is written

#### Scenario: Undo removes created definitions
- **WHEN** an import that created two field definitions is undone
- **THEN** the definitions and the tasks are removed as one undo, and a definition that existed before the import is untouched

### Requirement: Google Tasks structure
A Google Takeout `Tasks.json` SHALL be recognised by its top-level `items` array of lists each holding `kind` `tasks#taskList` and an `items` array of `tasks#task` objects. Each list SHALL become a project (a list titled "My Tasks" or `@default` SHALL go to the target project, Inbox by default), and an item whose `parent` names another item SHALL become that item's subtask. Items with `deleted` or `hidden` set and a completed status older than the export SHALL still be imported as completed tasks, so a history of done tasks is kept; items with `deleted` true SHALL be skipped with a note counting them.

#### Scenario: Lists and subtasks
- **WHEN** `Tasks.json` has a list "Groceries" with an item "Fruit" and an item "Apples" whose `parent` is "Fruit"
- **THEN** the project "Groceries" is created with "Fruit" as a task and "Apples" as its subtask

#### Scenario: Default list
- **WHEN** a list is titled "My Tasks" and the user chose no target project
- **THEN** its items go to the Inbox and the preview notes it

### Requirement: Google Tasks attributes and dates
A Google Tasks item SHALL keep its `title`, its `notes` as the description, its `status` (`completed` with `completed` as the completion time), and its `due` as a floating due date without a time (Google Tasks stores dates at midnight UTC; the date part SHALL be used as written, never shifted by the import's time zone). A `links` entry SHALL become a link attachment. Google Tasks has no priority, labels or recurrence in the file, so none are produced and nothing is warned.

#### Scenario: Due date is not shifted
- **WHEN** an item has `due` `2026-11-03T00:00:00.000Z` and the import's time zone is `America/Los_Angeles`
- **THEN** the task is due on 2026-11-03 without a time

#### Scenario: Completed item
- **WHEN** an item has `status` `completed` and `completed` `2026-10-01T09:12:00.000Z`
- **THEN** the task is imported completed at that instant

#### Scenario: Malformed item
- **WHEN** an item has no `title` or its `due` is not a timestamp
- **THEN** the row without a title is an error naming the list and position, a bad `due` is a warning and the task is imported without a due date, and with `skip_rows` the rest of the file is still imported

### Requirement: Trello structure
A Trello board JSON export SHALL be recognised by its top-level `id`, `name`, `lists`, `cards` and `checklists` keys. The board SHALL become one project, each open list a section in the board's order (so the project opens as a board on the importing device), each card a task in its list's section, each checklist item a subtask (checked items completed), and the board's labels labels. Cards and lists that are `closed` (archived) SHALL be imported completed and placed in their section; a `closed` list's cards SHALL keep the list as their section. A ZIP of several board exports SHALL be imported as one job.

#### Scenario: Lists become board columns
- **WHEN** a board "Renovation" has lists "To do", "Doing" and "Done" with cards in each
- **THEN** the project "Renovation" has those three sections in that order, each with its cards, and opens as a board on the importing device

#### Scenario: Checklist becomes subtasks
- **WHEN** a card has a checklist "Steps" with two items, one `complete`
- **THEN** the task has two subtasks, one completed

#### Scenario: Archived card
- **WHEN** a card is `closed`
- **THEN** it is imported completed, in its list's section, and the preview counts it as completed

### Requirement: Trello attributes and dates
A Trello card SHALL keep its `name` as the title, its `desc` as the description, its labels (by name; a label with a colour and no name SHALL be named after the colour), its `due` as a floating due date with a time converted from UTC to the import's time zone, `dueComplete` as completed, `start` as the start date, and `dateLastActivity` ignored. Comment actions (`commentCard`) in the export SHALL be appended to the description under a "Comments" heading with their author's name and date, because their authors cannot be kept. Attachments with a URL SHALL become link attachments; uploaded files SHALL be dropped with a warning. Members SHALL be dropped with a warning unless the card's member is the importing user's full name or username, in which case the task stays assigned to them. Custom field items with a number, text, checkbox or list value SHALL become custom field values ("Imported custom fields"). The card's `shortUrl` SHALL be the origin's URL.

#### Scenario: Due with a time
- **WHEN** a card has `due` `2026-11-05T17:00:00.000Z` and the import's time zone is `Europe/Rome`
- **THEN** the task is due 2026-11-05 at 18:00

#### Scenario: Comments kept as text
- **WHEN** a card has two `commentCard` actions
- **THEN** the description ends with a "Comments" heading and one line per comment with the author's name and date, and the row warns once that comment authors cannot be kept

#### Scenario: File attachment dropped
- **WHEN** a card has an attachment that is an uploaded file and another that is a link
- **THEN** the link becomes a link attachment and the file is dropped with a warning naming it

### Requirement: Asana structure
An Asana project CSV export SHALL be recognised by a header containing `Task ID`, `Created At`, `Completed At`, `Last Modified`, `Name`, `Section/Column`, `Assignee`, `Due Date` and `Parent task`. The file's rows SHALL go to one project named after the file (an archive entry's name without its extension) or the target project, `Section/Column` SHALL become sections in first-seen order (and the project opens as a board on the importing device when the file names a column for every task), and a row whose `Parent task` names another row's `Name` SHALL become that row's subtask. The optional `Projects` column SHALL be shown as a note and not create projects, since one file is one project.

#### Scenario: Sections and subtasks
- **WHEN** a CSV has rows in "Backlog" and "In progress", one row with `Parent task` "Write brief"
- **THEN** the project has the two sections and the row is a subtask of "Write brief"

#### Scenario: Parent not in the file
- **WHEN** a row's `Parent task` names no row of the file
- **THEN** the task is imported at the top level with a warning naming the parent

### Requirement: Asana attributes and dates
An Asana row SHALL keep `Name` as the title, `Notes` as the description, `Tags` as labels, `Due Date` as a floating due date (a `Due Time` or a time in the value in the import's time zone when present), `Start Date` as the start date, `Completed At` as completed at that instant, `Created At` as the creation time, and `Priority` (High, Medium, Low) as p1, p2, p3 when the column exists as Asana's built-in field. `Assignee` SHALL be kept only when it is the importing user's email address, otherwise dropped with a warning. Every other column not in the documented list SHALL be treated as a custom field column ("Imported custom fields"): numeric values as a number field, `Yes`/`No` as a checkbox, dates as a date field, at most ten distinct text values across the file as a choice field, otherwise a text field. `Blocked By (Dependencies)` SHALL become dependencies on rows of the same file. Rows with an `Assignee Email` or `Collaborators` column SHALL drop those with a warning.

#### Scenario: Custom column becomes a field
- **WHEN** a CSV has a column "Budget" with numeric values
- **THEN** a number field "Budget" is created on the project and each task carries its value

#### Scenario: Dependencies in the file
- **WHEN** a row's `Blocked By (Dependencies)` names "Order paint" and that row exists in the file
- **THEN** the task waits for the "Order paint" task

#### Scenario: Unreadable date
- **WHEN** a row's `Due Date` is `soon`
- **THEN** the task is imported without a due date and the row warns quoting the value

### Requirement: Microsoft To Do structure
Microsoft To Do has no export of its own. The `microsoft-todo-json` format SHALL read a JSON document holding the Microsoft Graph To Do shape, as written by the script in the switch guide: an array (or a `value` array) of `todoTaskList` objects, each with `displayName`, `wellknownListName` and a `tasks` array of `todoTask` objects (`id`, `title`, `body`, `importance`, `status`, `dueDateTime`, `startDateTime`, `completedDateTime`, `createdDateTime`, `reminderDateTime`, `recurrence`, `categories`, `checklistItems`, `linkedResources`). It SHALL be recognised by the presence of `wellknownListName` or of a task with `importance` and `dueDateTime`. Each list SHALL become a project (the `defaultList` SHALL go to the target project, Inbox by default; the `flaggedEmails` list SHALL become a project "Flagged emails"; `none`, `unknownFutureValue` and any other value SHALL become a project of the list's name), each task a task, each checklist item a subtask with its `createdDateTime`. A list with `isShared` true SHALL add a preview note saying it is imported as the user's own project. The switch guide SHALL name this PowerShell and Microsoft Graph export as the way to get the data out of To Do today, and SHALL say that once Microsoft publishes its own To Do export, OpenTodo checks that file and supports it if it can. The import writes through operations like every other import, so offline devices converge on the imported entities when they next sync.

#### Scenario: Lists and checklist items
- **WHEN** the file has a list "Home" with a task "Fix tap" holding two `checklistItems`, one `isChecked`
- **THEN** the project "Home" has the task with two subtasks, one completed

#### Scenario: Default list
- **WHEN** a list has `wellknownListName` `defaultList`
- **THEN** its tasks go to the target project (Inbox by default) and the preview notes it

#### Scenario: Not a To Do file
- **WHEN** a JSON array of objects has neither `wellknownListName` nor tasks with `importance`
- **THEN** it is not detected as `microsoft-todo-json` and the generic JSON profiles decide as before

#### Scenario: Shared list
- **WHEN** a list "Family" has `isShared` true
- **THEN** the project "Family" is created and the preview notes that the list is shared in To Do and is imported as the user's own project

#### Scenario: The guide names the way out
- **WHEN** a Microsoft To Do user opens the Microsoft To Do switch guide
- **THEN** it gives the PowerShell script that reads the lists through Microsoft Graph as today's export, says that Microsoft's own export will be checked and supported if it can be once Microsoft publishes it, and claims no other file is read

### Requirement: Microsoft To Do attributes and dates
A To Do task SHALL keep its `title`, its `body.content` as the description (HTML converted to plain text as browsers read the markup: comments and the elements whose content is never shown as text (head, title, style, script, template, noscript, noembed, noframes, iframe, object, svg, select and textarea) are removed with their content, list items become `- ` lines, breaks and the ends of paragraphs, blocks, lists, headings and table rows become line breaks, other tags are removed and entities decoded; the content of `xmp` and `plaintext`, a stray `<` and a tag cut off by the end of the body stay as written), `importance` `high` as p1, `normal` as p4 and `low` as p4, `status` `completed` with `completedDateTime` as the completion, `categories` as labels, a `linkedResources` entry with a `webUrl` as a link attachment (and, when it is the only one, as the task's origin URL) and one without `webUrl` dropped with a warning, and `dueDateTime` and `startDateTime` as floating dates without a time: To Do stores the local midnight of the chosen day and Graph usually returns it converted to UTC (15 April at UTC+2 is `2023-04-14T22:00:00` UTC), so a value at exactly midnight, in whatever zone it names (UTC included), SHALL be taken as the written day, and any other value SHALL be converted from its `timeZone` into the import's time zone and rounded to the nearest midnight there; a zone the server does not know SHALL fall back to the written date; a `reminderDateTime` SHALL become an absolute reminder at that instant in its named zone. The statuses `notStarted`, `inProgress`, `waitingOnOthers` and `deferred` SHALL be open tasks; any other status SHALL be an open task with a warning. `recurrence` (`pattern` and `range`) SHALL become the rule that gives the same dates where the grammar expresses it: `daily`, `weekly` on days, `absoluteMonthly`, `relativeMonthly` on one weekday or on Monday to Friday, `absoluteYearly` and `relativeYearly`, each with its `interval` where the grammar has one, and a range of type `endDate` as `until` and `numbered` as `for N times`; any other pattern SHALL be a warning and no rule, and a range end the rule cannot carry SHALL be dropped with a warning, keeping the rule. A completed task SHALL carry no rule, since To Do keeps the repeat on the open task it created. `startDateTime` SHALL become the start date. Attachments other than links SHALL be dropped with a warning.

#### Scenario: Due date in a named zone
- **WHEN** a task has `dueDateTime` `{dateTime: "2026-11-03T00:00:00.0000000", timeZone: "Pacific Standard Time"}`
- **THEN** the task is due on 2026-11-03 without a time, whatever the import's time zone

#### Scenario: Due date returned in UTC
- **WHEN** a task has `dueDateTime` `{dateTime: "2023-04-14T22:00:00.0000000", timeZone: "UTC"}` and the import's time zone is Europe/Berlin (or UTC)
- **THEN** the task is due on 2023-04-15 without a time

#### Scenario: Midnight UTC east of UTC+12
- **WHEN** a task has `dueDateTime` `{dateTime: "2026-11-03T00:00:00.0000000", timeZone: "UTC"}` and the import's time zone is Pacific/Auckland or Pacific/Kiritimati
- **THEN** the task is due on 2026-11-03 without a time

#### Scenario: Weekly recurrence
- **WHEN** a task's `recurrence.pattern` is `{type: "weekly", interval: 1, daysOfWeek: ["monday", "wednesday"]}`
- **THEN** the task gets the rule `every monday, wednesday`

#### Scenario: Reminder kept
- **WHEN** a task has `reminderDateTime` `{dateTime: "2026-11-03T09:00:00.0000000", timeZone: "W. Europe Standard Time"}` and `isReminderOn` true
- **THEN** the task has an absolute reminder at 09:00 Central European Time on that day

#### Scenario: Nth weekday of the month
- **WHEN** a task due 2026-11-12 has `recurrence.pattern` `{type: "relativeMonthly", interval: 1, daysOfWeek: ["thursday"], index: "second"}`
- **THEN** the task gets the rule `every 2nd thursday` and the row has no warning

#### Scenario: Every two weeks until a date
- **WHEN** a task due 2026-11-02 has `pattern` `{type: "weekly", interval: 2, daysOfWeek: ["monday", "thursday"]}` and `range` `{type: "endDate", endDate: "2027-06-30"}`
- **THEN** the task gets the rule `every 2 weeks on monday, thursday until 2027-06-30`

#### Scenario: Pattern the grammar cannot say
- **WHEN** a task's pattern is `{type: "relativeMonthly", daysOfWeek: ["monday", "friday"], index: "first"}`
- **THEN** the task is imported without a rule and the row warns quoting the pattern

#### Scenario: Outlook HTML body
- **WHEN** a task's `body` is `{contentType: "html"}` holding a document with a `<style>` block, a comment, a `<script>` element and a list
- **THEN** the description holds the visible text with the list items as `- ` lines, and none of the CSS, the comment or the script

#### Scenario: Outlook status
- **WHEN** a task has `status` `waitingOnOthers`
- **THEN** it is imported as an open task without a warning, and a task with `status` `paused` is an open task with a warning naming the status

#### Scenario: Completed repeating task
- **WHEN** a task has `status` `completed` and a daily `recurrence`
- **THEN** it is imported completed and without a rule

#### Scenario: Stray less-than sign in a body
- **WHEN** a task's HTML body is `<div>a < b<i>c</i></div>`, or ends in `a <a href="x>text`
- **THEN** the description is `a < bc`, or `a <a href="x>text`: no text between the `<` and the next tag is lost

### Requirement: Apple Reminders file
Apple Reminders has no export of its own. The `apple-reminders-json` format SHALL read the JSON the switch guide's Shortcut writes: an array of objects with `list`, `title`, `notes`, `dueDate`, `isCompleted`, `completionDate`, `creationDate`, `priority`, `flagged`, `tags`, `url`, `identifier`, `parent` and `subtasks` (an array of the same shape), recognised by the presence of `identifier` and `isCompleted` on every object. Each distinct `list` SHALL become a project ("Reminders", the default list, SHALL go to the target project), each object a task, `subtasks` and `parent` references subtasks. The switch guide SHALL say first that a CalDAV connection to the server moves the same data without a file, and present the Shortcut for people who want a one-time copy.

#### Scenario: Lists and subtasks
- **WHEN** the file has reminders in lists "Groceries" and "Work", one with two `subtasks`
- **THEN** two projects are created and the reminder has two subtasks

#### Scenario: Partial Shortcut output
- **WHEN** an object lacks `identifier` or `isCompleted`
- **THEN** the file is not detected as `apple-reminders-json`, and when the format is chosen by hand the row is an error naming the missing key

### Requirement: Apple Reminders attributes and dates
A reminder SHALL keep its `title`, `notes` as the description, `priority` (Apple's 1 high, 5 medium, 9 low, 0 none) as p1, p2, p3, p4, `flagged` as the label `flagged`, `tags` as labels, `url` as a link attachment, `isCompleted` with `completionDate` as the completion, `creationDate` as the creation time, and `dueDate` as a floating due date with its time when the Shortcut wrote one (an all-day reminder has no time). Dates are written by Shortcuts in the device's zone as ISO 8601 with an offset and SHALL be converted to the import's time zone. Repeat rules and location or message triggers are not in the Shortcut output and SHALL be named in the guide as not carried.

#### Scenario: Priority mapping
- **WHEN** a reminder has `priority` 1
- **THEN** the task is p1

#### Scenario: Timed reminder
- **WHEN** a reminder has `dueDate` `2026-11-03T17:30:00+01:00` and the import's time zone is `Europe/Rome`
- **THEN** the task is due 2026-11-03 at 17:30

### Requirement: Any.do file
Any.do has no export of its own. The `anydo-json` format SHALL read the JSON of Any.do's account data request (Settings → Privacy → Request my data), recognised by top-level `categories` and `tasks` arrays whose tasks carry `categoryId`, `globalTaskId` (or `id`) and `status`. Each category SHALL become a project (the category marked `isDefault` SHALL go to the target project), each task a task, a task whose `parentGlobalTaskId` names another a subtask. `docs/import.md` SHALL state that this file was verified on the fixture obtained through that request and that Any.do may change it without notice.

#### Scenario: Categories and subtasks
- **WHEN** the file has categories "Personal" and "Work" and a task whose `parentGlobalTaskId` names another task
- **THEN** two projects are created and the task is a subtask of the named one

#### Scenario: Not an Any.do file
- **WHEN** a JSON document has `tasks` but no `categories` array or no `categoryId` on its tasks
- **THEN** it is not detected as `anydo-json` and the generic JSON profiles decide as before

### Requirement: Any.do attributes and dates
An Any.do task SHALL keep its `title`, its `note` as the description, `priority` `High` as p1 and `Normal` as p4, `status` `CHECKED` or `DONE` as completed (`DELETED` skipped with a count), `dueDate` (Unix milliseconds) as a floating due date in the import's time zone, with its time unless it falls on midnight, `repeatingMethod` (`TASK_REPEAT_DAY`, `_WEEK`, `_MONTH`, `_YEAR`) as a rule, `tags` as labels, `alert` as an absolute reminder, and `creationDate` as the creation time. Shared-list members, attachments and the "moment" plan SHALL be dropped with a warning when present.

#### Scenario: Due at midnight is a date
- **WHEN** a task's `dueDate` is midnight of 2026-11-03 in the import's time zone
- **THEN** the task is due 2026-11-03 without a time

#### Scenario: Weekly repeat
- **WHEN** a task has `repeatingMethod` `TASK_REPEAT_WEEK`
- **THEN** the task gets the rule `every week` from its due date

### Requirement: Import into a chosen workspace
The import options SHALL accept `workspace`, the id of one of the importing account's workspaces, on the preview and on the job. Every project, label and saved view an import creates, and every task it creates without a project, SHALL carry that workspace as its `workspace_id` (no field for the default workspace); tasks in a project follow their project. Existing projects and labels SHALL be reused by name, and open tasks matched as possible duplicates, only within that workspace. Without the option an import SHALL target the default workspace, except an own export, which keeps the per-workspace mapping of "Own export completeness"; with the option an own export SHALL put every item into the chosen workspace and SHALL create no workspace. An id that is not one of the account's workspaces SHALL be refused with 400 `invalid_input` before anything is read or written, without revealing whether the workspace exists; a target project that is not in the chosen workspace SHALL be refused the same way. The imported items are ordinary operations: they reach other devices on their next sync, converge by last-writer-wins, and undo of the job removes them wherever they are. Import needs a connection; offline, the screen disables the choice with the rest of the form.

#### Scenario: Work tasks into Work
- **WHEN** a user with the workspaces "Personal" (default) and "Work" imports a Todoist backup with 12 projects and 40 Inbox tasks, choosing Work
- **THEN** the 12 projects, their labels and the 40 Inbox tasks are in Work on every device after sync, Personal is unchanged, and the preview said "12 new projects into Work"

#### Scenario: Name matching stays in the workspace
- **WHEN** Personal has a project "Errands" and a file with a project "Errands" is imported into Work
- **THEN** a new "Errands" project is created in Work and Personal's project receives no task

#### Scenario: Own export into one workspace
- **WHEN** an own export with the workspaces "Personal" and "Family" is imported into an account, choosing Work
- **THEN** every imported project, label, view and project-less task is in Work, no "Family" workspace is created, and the preview notes that everything goes into Work

#### Scenario: Own export as in the export
- **WHEN** the same export is imported without the workspace option
- **THEN** its workspaces are mapped and created as "Own export completeness" describes

#### Scenario: Unknown or foreign workspace
- **WHEN** the options name a workspace id that does not exist, or one of another account the user is not a member of
- **THEN** the response is 400 `invalid_input` naming `workspace`, no job is created, and the message is the same in both cases

#### Scenario: Target project in another workspace
- **WHEN** the options choose Work and name a target project that is in Personal
- **THEN** the response is 400 `invalid_input` naming `targetProject` and no job is created

#### Scenario: Undo an import into Work
- **WHEN** the user undoes a finished job that imported 5 projects into Work
- **THEN** the 5 projects and their tasks carry `deleted_at` and disappear from Work on every device after sync

#### Scenario: Unauthenticated preview with a workspace
- **WHEN** a preview naming a workspace is sent without a session or bearer token
- **THEN** the response is 401 `unauthorized` and the file is not read

### Requirement: Workspace choice on the Import screen
When the account has more than one workspace, the Import screen SHALL offer a Workspace choice next to the other options, listing every workspace and defaulting to the workspace currently open on the device; for an own export it SHALL also offer "As in the export", first and as the default. The target-project picker SHALL list the projects of the chosen workspace, and the preview SHALL name the chosen workspace ("3 new projects into Work", or "Everything goes into Work"). With one workspace the choice SHALL be hidden and no option sent. The choice is reachable with the keyboard like the other options and disabled offline.

#### Scenario: Default is the open workspace
- **WHEN** the device is in "Work" and the user opens Import and picks a CSV file
- **THEN** the Workspace choice shows Work and the preview reads "… into Work"

#### Scenario: One workspace
- **WHEN** the account has only its default workspace
- **THEN** the screen shows no Workspace choice and the request carries no workspace option

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** the Workspace choice is disabled with the rest of the form

### Requirement: Rows without ids get content ids
A row of a JSON file that carries no id of its own SHALL get a source id derived from its content (its title, description, project or list, section and parent) and its order among equal rows in the file, never from its position alone, so a different file is never reported as `already_imported` because of an earlier import, and the same file imported again still is.

#### Scenario: A second file without ids
- **WHEN** a user imports a JSON array of tasks without ids, then previews another JSON file without ids with other tasks
- **THEN** every task of the second file is reported as `create`, none as `already_imported`

#### Scenario: The same file again
- **WHEN** the user previews the first file again
- **THEN** every row is reported as `skip` with reason `already_imported`

#### Scenario: Lists without ids
- **WHEN** a user imports `{"lists": [{"title": "Work", …}]}` without ids, then a file whose list "Personal" has no id
- **THEN** "Personal" becomes its own project, and its tasks are not put into "Work"

### Requirement: OmniFocus structure and attributes
An OmniFocus CSV export SHALL be recognised by its header, which starts with `Task ID,Type,Name,Status,Project`, followed by `Context` or `Tags`, in UTF-8 or UTF-16. Columns SHALL be found by name, so OmniFocus 4.7's `Planned Date` is read too. Projects SHALL become projects; folders are not in the file. Each action's dotted `Task ID` SHALL give its place: the nearest project row is its project and the nearest action its parent, so action groups become tasks with subtasks. Because a Task ID is a position, the source id SHALL be derived from the item's path of names, so a later export of the same database skips what was imported. These columns SHALL be mapped:
- `Context` or `Tags`, split on commas, to labels;
- `Start Date` to the start date;
- `Due Date` to the due date and time, in the import's time zone;
- `Planned Date` to the due date and time, the `Due Date` then becoming the deadline;
- `Completion Date` to `completed_at`;
- `Duration` to the estimate;
- `Flagged` to priority 1;
- `Notes` to the description.

A done or dropped project SHALL be imported archived with a warning. A `Dropped` action SHALL be imported completed with a warning. Repeat rules are not in the file, and the preview SHALL say so once as a file-level note.

#### Scenario: Hierarchy from task ids
- **WHEN** a file has project `2` "Move house", action `2.1` "Pack" and action `2.1.1` "Buy boxes"
- **THEN** the project "Move house" is created with "Pack" as a task and "Buy boxes" as its subtask

#### Scenario: Flag and tags
- **WHEN** an action is flagged and has tags `Errands, Phone`
- **THEN** the task has priority 1 and the labels `Errands` and `Phone`

#### Scenario: Unreadable date
- **WHEN** an action's `Due Date` cannot be read
- **THEN** the task is imported without a due date and the row carries a warning naming the value

### Requirement: Vikunja structure and attributes
A Vikunja data export SHALL be recognised by a ZIP holding `VERSION` and a `data.json` array of projects with `id`, `title`, `tasks` and `hex_color`. The export SHALL be mapped as follows:
- Projects SHALL become projects, with `parent_project_id` giving sub-projects, and archived projects SHALL be archived.
- The buckets of a project's first Kanban view SHALL become sections, except its done bucket, and the project SHALL open as a board. A project whose open tasks all sit in one bucket never used its board and SHALL get no sections. The default `Inbox` project SHALL not be created: its tasks go to the import's target project.
- A task SHALL keep `title`, its `description` as text, `done` and `done_at`, `due_date`, `start_date` as the start date, labels, its subtask and parent relations, and its `blocked` relations as `blocked_by`.
- `priority` SHALL map 5 and 4 to 1, 3 to 2, 2 to 3, and 0 and 1 to 4.
- `repeat_after` SHALL become a recurrence rule when it is a whole number of days, and `repeat_mode` 1 SHALL become a monthly rule.
- Reminders SHALL be kept, absolute or relative to the due or start date.
- Attachments in the ZIP SHALL become file attachments of the task.

Everything else SHALL be dropped with a warning, except display-only colours and percentages, which are dropped silently.

#### Scenario: Buckets become sections
- **WHEN** a Vikunja project has a Kanban view with buckets "Backlog", "Doing" and a done bucket "Done", and a task in "Doing"
- **THEN** the project has sections "Backlog" and "Doing", the task is in "Doing", and no "Done" section is created

#### Scenario: Weekly repeat
- **WHEN** a task has `repeat_after` 604800 and `repeat_mode` 0
- **THEN** the task repeats every 7 days

#### Scenario: Attachment in the archive
- **WHEN** a task lists an attachment whose file is in the ZIP
- **THEN** the task has a file attachment with that name and bytes, owned by the importing account

### Requirement: Notion structure and column mapping
A Notion "Markdown & CSV" export SHALL be recognised by a ZIP whose CSV entries are named with a 32-hex page id suffix. Each database CSV SHALL become a project named after the database, and each row a task. The first column SHALL be the title. The row's Markdown page, when present in the ZIP, SHALL become the description. A parent-item relation SHALL give subtasks. The preview SHALL propose a column for each of the roles status, due, labels, priority, project and notes, guessed from the column names in the six app languages and from the values, and SHALL return them as `columns.roles`, with every usable column in `columns.available`. When a format was chosen for a file that detection reads as another format, the preview SHALL name that format as `detected`. `POST /api/v1/import/preview` and `POST /api/v1/import` SHALL accept `columns` to override the guesses, with a role set to `null` meaning it is not imported. A column name not in the file SHALL be refused with a 400 `invalid_input` error. Columns with no role SHALL be dropped and named once in a file-level note. A Notion date range SHALL set the start date from its first value and the due date from its second.

#### Scenario: Guessed mapping
- **WHEN** a Notion task database with columns `Name`, `Status`, `Due`, `Tags` and `Assignee` is previewed
- **THEN** the preview proposes `Status` as status, `Due` as due and `Tags` as labels, and notes that `Assignee` is not imported

#### Scenario: Changed mapping
- **WHEN** the user sets the due role to the column `Do date` and previews again
- **THEN** the tasks' due dates come from `Do date`, and the commit with the same `columns` imports them that way

#### Scenario: Unknown column
- **WHEN** a preview request names a column `Deadline` that the file does not have
- **THEN** the response is a 400 `invalid_input` error naming the column and nothing is read further

#### Scenario: Page body as description
- **WHEN** a row's page in the export has a body with two paragraphs and a checklist
- **THEN** the task's description holds that Markdown body

### Requirement: Super Productivity structure and attributes
A Super Productivity backup SHALL be recognised by top-level `task` and `project` objects that each have `ids` and `entities`. The backup SHALL be mapped as follows:
- Projects SHALL become projects and tags SHALL become labels, except the built-in `TODAY` tag. A task tagged `TODAY` SHALL be due on the import date, with a warning.
- Tasks and archived tasks SHALL keep the title, notes as the description, completion with `doneOn`, and subtasks.
- `dueDay` or `dueWithTime` SHALL give the due date and time in the preview's time zone.
- `timeEstimate` SHALL give the estimate in minutes, rounded up.
- Each day of `timeSpentOnDay` SHALL become one time entry on that day, starting at 09:00 floating and lasting that day's time, capped at 24 hours with a warning.
- A repeat configuration SHALL become a recurrence rule when the rule grammar can express it, and SHALL be dropped with a warning otherwise.

#### Scenario: Tracked time carries over
- **WHEN** a task has `timeSpentOnDay` `{"2026-10-01": 1800000, "2026-10-02": 3600000}`
- **THEN** the task has two time entries, 30 minutes on 1 October and 60 minutes on 2 October, and the project's tracked time shows 1 h 30 min

#### Scenario: Weekly repeat on weekdays
- **WHEN** a repeat configuration has `repeatCycle` `WEEKLY`, `repeatEvery` 1 and Monday and Thursday set
- **THEN** the task repeats every week on Monday and Thursday

### Requirement: Tududi structure and attributes
A copy of Tududi's SQLite database SHALL be recognised by its `tasks`, `projects`, `areas` and `tags` tables and a `uuid` column on `tasks`. It SHALL be read only, from a private temporary copy deleted after the preview or import, as the Things database is. The database SHALL be mapped as follows:
- Areas SHALL become parent projects, projects SHALL become projects, and tasks SHALL become tasks, with `parent_task_id` giving subtasks.
- Tags SHALL become labels.
- Priority `high`, `medium` and `low` SHALL map to 1, 2 and 3.
- `due_date` SHALL give the due date.
- A `done` or `archived` status SHALL mark the task completed.
- A task's note SHALL become its description, and project notes SHALL be appended to the project's notes.
- A recurrence SHALL become a rule when the grammar can express it.

A database whose tables lack a column the mapping needs SHALL be refused with a 400 `unsupported_format` error naming the Tududi versions tested.

#### Scenario: Area, project and subtask
- **WHEN** the database has area "Home", project "Garden" in it, a task "Plant tulips" and a subtask "Buy bulbs"
- **THEN** "Home" is a parent project of "Garden", which holds "Plant tulips" with "Buy bulbs" as its subtask

#### Scenario: Unknown schema
- **WHEN** a SQLite file has a `tasks` table without the columns the mapping needs
- **THEN** the preview is refused with a 400 `unsupported_format` error and the temporary copy is deleted

### Requirement: Switching from another app
The Import screen SHALL offer a **Switching from…** picker, built with the shared Combobox, listing every app in the migration matrix. Choosing an app SHALL do three things:
- set the format override to that app's format, while still warning when the file is detected as another format;
- show the export steps of that app's switch guide inline, taken from the guide's `#export` section in the bundled help;
- link to the full guide.

With no app chosen, the screen SHALL behave as before. The picker SHALL be disabled while offline, like the file picker. On an account with end-to-end encryption it SHALL say that imported text is written in plaintext until an unlocked device re-encrypts it, and that duplicates of encrypted names cannot be detected. Every step SHALL be reachable with the keyboard. Because the picker only fills existing import options, it adds no route. The import routes' authentication is unchanged.

#### Scenario: Choose an app
- **WHEN** the user opens Import data, chooses "Vikunja" in Switching from… and picks a file
- **THEN** the Vikunja export steps are shown above the file picker, the preview uses `vikunja-export`, and a "Full guide" link opens `docs/switch/vikunja.md`

#### Scenario: Wrong file for the chosen app
- **WHEN** the user chose "Notion" and picks a Todoist backup ZIP
- **THEN** the preview warns that the file looks like `todoist-backup` and offers to switch to that format

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** the picker and the file picker are disabled and the screen explains that import needs a connection

#### Scenario: Unauthenticated preview
- **WHEN** a preview with a format chosen through the picker is sent without a session or bearer token
- **THEN** the response is a 401 `unauthorized` error and the file is not read

### Requirement: Every listed competitor has a verified path
`docs/switch/README.md` SHALL hold a migration matrix with one row per app: Todoist, TickTick, Things, OmniFocus, Any.do, Microsoft To Do, Google Tasks, Apple Reminders, Vikunja, Trello, Asana, Notion, Super Productivity, Tududi and Linear. Each row SHALL give the format id, what comes with you, what stays behind, and the date and app version of the last check against a real export. A repository check SHALL fail when an app of that list has no row, or its format id is not a format of the importer, or it has no switch guide with an export section, or it has no fixture from a real account with a golden preview. The release preparation for 1.0 and later SHALL fail when any row's last check is more than 120 days older than the release date.

#### Scenario: Missing fixture
- **WHEN** a contributor adds the Tududi row but no `internal/importer/testdata/tududi-db/*.golden.json`
- **THEN** `make repo-check` fails naming Tududi and the missing fixture

#### Scenario: Stale check at release
- **WHEN** `make release-prepare` runs for 1.0.0 and the OmniFocus row was last checked 200 days before
- **THEN** the release preparation fails naming the row, and ordinary pull request checks are not affected

#### Scenario: Matrix is complete
- **WHEN** a reader opens Switch from another app
- **THEN** every one of the fifteen apps has a row and a guide, and none says "not supported"

### Requirement: Field and nesting limits

Within the file size and row limits, the server SHALL refuse a CSV file in which any record, the header included, has a field over 1 MiB, more than 4 MiB in total or more than 1,000 fields, and a JSON file, uploaded or inside a ZIP, whose objects and arrays are nested more than 256 levels deep. Brackets inside JSON strings SHALL NOT count. A refused file SHALL answer `413 too_large` with a message naming the limit, and for CSV the line; no job SHALL be created and nothing SHALL be written. These limits apply to every CSV profile. Imports run on the server; a refused file writes no ops, so offline behaviour and convergence are unaffected.

#### Scenario: CSV field over the limit

- **WHEN** someone previews or imports a CSV file whose third line has a field of more than 1 MiB
- **THEN** the response is `413 too_large` naming the field limit and line 3, and no job exists afterwards

#### Scenario: CSV record with too many fields

- **WHEN** a CSV file has a record with more than 1,000 fields
- **THEN** the response is `413 too_large` naming the field count limit

#### Scenario: JSON nested too deep

- **WHEN** someone uploads a JSON file, or a ZIP holding one, with arrays nested 257 levels deep
- **THEN** the response is `413 too_large` saying the file is nested more than 256 levels, and nothing is imported

#### Scenario: Real exports are unaffected

- **WHEN** an export from a supported app within the size and row limits is imported
- **THEN** it imports as before

### Requirement: iCalendar task files
The server SHALL import an iCalendar file (RFC 5545) as the format `ics`, reading each `VTODO` with the same mapping as a `VTODO` sent over CalDAV: `SUMMARY` and `DESCRIPTION` as the title and the description, `PRIORITY` with the CalDAV priority table, `DUE`, `DTSTART` and their shapes as the due date, its time and the deadline (a `DTSTART` alone as the start date), `STATUS:COMPLETED` or `CANCELLED` or a `COMPLETED` time as completion at that time, `CREATED` as the creation time, `CATEGORIES` as labels, an `RRULE` the rule grammar can express as the task's repeat rule, `ESTIMATED-DURATION` as the estimate, OpenTodo's own `X-OPENTODO-START`, `X-OPENTODO-EVENING` and `X-OPENTODO-ENERGY` properties, and each display `VALARM` as a reminder. A zoned or UTC time SHALL become the wall time in the import's time zone. A `RELATED-TO` with `RELTYPE=PARENT` or without `RELTYPE` SHALL make the task a subtask of the task with that `UID` in the same file, wherever that task appears in the file, and `RELTYPE=DEPENDS-ON` SHALL make it blocked by that task. A file with `X-WR-CALNAME` SHALL become one project of that name (a live project of that name is reused); a file without it SHALL go to the Inbox or the chosen target project. Each task SHALL carry the origin `{kind: "import", provider: "ics", id: <UID>}`, read as "iCalendar". A `VTODO` the mapping cannot read (no `UID`, a value the mapping refuses, a component cut off before its `END`) SHALL be one row in error with the reason, and the rest of the file SHALL still import; components other than `VTODO` and `VTIMEZONE` SHALL be reported in a file note and not imported; a repeat rule, an alarm, a skipped occurrence (`EXDATE`) or a changed occurrence (`RECURRENCE-ID`) the model cannot hold SHALL be dropped with a row warning. The import screen SHALL list the format as "iCalendar tasks (.ics)" and its file picker SHALL accept `.ics` files. Like every import, the job writes ordinary operations with device `import`: devices that were offline receive the tasks on their next sync and converge under last-writer-wins, and the whole import can be undone.

#### Scenario: Nextcloud list with subtasks
- **WHEN** a Nextcloud Tasks export with `X-WR-CALNAME:Groceries`, a task "Bake a cake" and two tasks with `RELATED-TO;RELTYPE=PARENT:<cake UID>`, one of them before the parent in the file, is imported
- **THEN** a project "Groceries" holds "Bake a cake" with the two tasks as its subtasks, each task's origin is `{kind: "import", provider: "ics", id: <its UID>}`, and a second preview of the same file reports every task as `skip` with reason `already_imported`

#### Scenario: RELATED-TO without RELTYPE
- **WHEN** a `VTODO` has `RELATED-TO:<UID>` with no `RELTYPE` and the file holds a `VTODO` with that `UID`
- **THEN** the task is imported as a subtask of that task

#### Scenario: Repeating task with an alarm
- **WHEN** a `VTODO` with `DUE;TZID=Europe/Berlin:20261120T090000`, `RRULE:FREQ=WEEKLY;BYDAY=FR` and a `VALARM` with `TRIGGER:-PT15M` is imported with the time zone `Europe/Berlin`
- **THEN** the task is due 2026-11-20 at 09:00, repeats every Friday, and has a reminder 15 minutes before its due time

#### Scenario: Completed task
- **WHEN** a `VTODO` with `STATUS:COMPLETED` and `COMPLETED:20261101T100000Z` is imported
- **THEN** the task is created completed at that instant

#### Scenario: Malformed component is skipped and reported
- **WHEN** a file holds three `VTODO`s and one of them has no `UID`
- **THEN** the preview lists that component as an `error` row with the reason, the other two as `create`, and the import creates the two

#### Scenario: Events are not imported
- **WHEN** a file holds `VTODO`s and two `VEVENT`s
- **THEN** the `VTODO`s are imported and a file note says that 2 VEVENT components are not imported

#### Scenario: Preview requires authentication
- **WHEN** an `.ics` file is sent to the preview route without a session or token
- **THEN** the server answers 401 and reads nothing, as for every other format

#### Scenario: A file that is not a calendar
- **WHEN** a file is uploaded with the format `ics` forced but holds no `BEGIN:VCALENDAR`
- **THEN** the preview is refused with a 400 `invalid_file` error saying the file is not an iCalendar file

### Requirement: Import from Todoist with an API token
The import screen SHALL offer, with Switch from: Todoist, a field for a Todoist API token. `POST /api/v1/import/todoist` with `{token}` SHALL make one request to Todoist's sync endpoint for the projects, sections, labels, tasks and comments, through the outbound policy without private-network targets or redirects, and answer Todoist's JSON, which the import previews and runs like an uploaded `json-items` file with the same options, limits and Undo. The token SHALL be used for that request only and never stored or logged. A token Todoist refuses SHALL answer 400 `invalid_token`, an answer over the import limit 413 `too_large`, an unreachable Todoist 502 `upstream_failed`, more than 10 requests an hour 429 `rate_limited`; demo instances and `read` or `agent` tokens SHALL be refused. A task's comments SHALL join the end of its notes.

#### Scenario: A free Todoist account
- **WHEN** a person without Todoist Premium pastes their API token and chooses Fetch from Todoist
- **THEN** the preview shows their projects, sections, labels and tasks with repeats, priorities and comments in the notes, and starting the import creates them with Undo, and the token is stored nowhere

#### Scenario: A wrong token
- **WHEN** the token is mistyped
- **THEN** the screen says Todoist did not accept it, and nothing is imported

### Requirement: Todoist notes as comments
Each `note` row of a Todoist CSV, read alone or from the backup ZIP, SHALL become a comment on the task right above it, authored by the importing account, in the file's order, and SHALL NOT be added to the task's description. The comment's body SHALL start with a line naming the note's original author in bold and its time in UTC, `**<author>** · <YYYY-MM-DD HH:MM> UTC`, then a blank line and the note's text. The author SHALL be the `AUTHOR` column without its trailing account id (`Pete (14148749)` is `Pete`) and the time the `DATE` column, an ISO 8601 instant. A missing author SHALL leave only the time, a missing or unreadable date only the author, and with neither the body SHALL be the note's text alone. One import SHALL create at most 5,000 comments; a note past that SHALL be appended to its task's description under a "Comments" heading instead. A note whose comment body would exceed the size limit of a comment body SHALL keep its first line, and its text SHALL be cut to fit at a character boundary and end in "…". The preview SHALL carry one file-level note with the count of notes added to descriptions and of comments cut. An import's comments SHALL NOT count against the per-account comment creation limit, and every other writer's comments SHALL. Undo SHALL remove the comments the import created, and importing the same file again SHALL create none. The comments are written as ops through the op log, so they reach every device on its next sync, offline devices included, and converge like any comment. This applies to the Todoist CSV only: the Todoist API import, other apps' exports and the own export keep their behaviour.

#### Scenario: Notes become comments with their author and time
- **WHEN** a Todoist task row is followed by a note by `Pete (14148749)` dated `2023-11-01T16:08:26.405000Z` and a second note without a date, and the import is committed
- **THEN** the task has two comments by the importing account, in that order, the first starting with `**Pete** · 2023-11-01 16:08 UTC` and the second with `**Pete**`, each followed by a blank line and the note, and the task's description has no "Comments" heading

#### Scenario: More notes than one import creates
- **WHEN** a Todoist backup has 5,002 notes
- **THEN** the first 5,000 become comments, the last two are appended to their task's description under "Comments", and the preview has one note saying that 2 notes were added to their tasks' description

#### Scenario: A note too long for a comment
- **WHEN** a note is larger than a comment body may be
- **THEN** it becomes a comment with its first line and its text cut to fit, ending in "…", the task's description is unchanged, the task's other notes become comments, and the preview has one note saying that 1 comment was cut to fit

#### Scenario: Not limited like a device
- **WHEN** a Todoist backup with 100 notes is imported while the account's comment limit is 60 a minute
- **THEN** all 100 comments are created, and a device of the account can still create its 60 comments in that minute and is refused the 61st with reason `rate_limited`

#### Scenario: Importing again and undoing
- **WHEN** the same backup is imported a second time, and the first import is then undone
- **THEN** the second import creates no comment, and Undo removes the comments the first one created

### Requirement: CSV cells written for spreadsheets
The CSV import SHALL undo the formula guard spreadsheet writers add: a cell that starts with `'` followed by any number of `'` and one of `=`, `+`, `@`, a tab or a carriage return, or a `-` not followed by a space, a tab or a digit, SHALL lose one leading `'`; any other leading `'` SHALL stay (`'- item`, `'-30`). A labels cell SHALL also accept names in quotes, so a name holding a comma stays one label (`Home, "Errands, town"`); a cell without quotes is split on commas as before. Parsing writes nothing by itself, so offline behaviour and convergence are those of any import.

#### Scenario: Guarded title
- **WHEN** a CSV row has the title `'=1+1 is two`
- **THEN** the task is titled `=1+1 is two`

#### Scenario: Another app's guarded mention
- **WHEN** a CSV row from another app has the title `'@john call back`
- **THEN** the task is titled `@john call back`: the leading `'` is read as the guard a spreadsheet writer added

#### Scenario: Apostrophe kept
- **WHEN** a CSV row has the title `'quoted'`
- **THEN** the task is titled `'quoted'`

#### Scenario: Label with a comma
- **WHEN** a CSV row has the labels cell `Home, "Errands, town"`
- **THEN** the task gets the two labels `Home` and `Errands, town`

### Requirement: Own export with content written on the device
On an account with end-to-end encryption, importing an OpenTodo JSON export (`"format":"opentodo-export"`) SHALL send the server no plaintext content. Before the preview and before the import, the device SHALL read the file and remove every content value from what it uploads: the value of every content field of every row that is not null, empty or an envelope, whatever its shape (coordinates made only of numbers, such as a task's location or a place's coordinates, included); every custom field value (`fields.<id>`) other than a number, a checkbox, null, empty or an envelope; every pending append that is not an envelope; every row of a routine, an attachment or a guest reply; and every top-level key that is not part of the export's structure (a template marker keeps only its day). A custom field container that is not an object, or an appends container that is not a list, SHALL be left out whole, and an append SHALL be uploaded only as its id and envelope. Values that are already ciphertext envelopes, empty or null, and values that are not content (ids, dates, flags, structure, workspace and theme names) SHALL be uploaded as they are. Whether the account encrypts SHALL be read from the device when the file is uploaded. The request SHALL carry the option `content` set to `device`.

With `content: "device"` the server SHALL refuse any format other than the own export with 400 `invalid_input`; SHALL drop any content value that is neither empty, null nor an envelope (a custom field's number or checkbox aside), whatever its shape, so it never enters an operation, a row title, an error or a log; SHALL skip routines, attachments and guest replies with a reason, counted in the preview and the job; SHALL report an item that already exists as updated under `existing: "overwrite"` even when none of its uploaded fields differ, so the device can compare its content; and SHALL otherwise plan and write the job as for any own export.

When the job is no longer running, the device SHALL read the job's items and write the content values it kept from the file through its normal write path, so each value is sealed at upload with its own operation's timestamp. It SHALL write a value only when the item's entity is the row's kind and its entity id is the id the file names, the device's row is in the person's own scope (never a shared project, whatever memberships the server sends), and either the job created the item and the field is still empty there, or the job updated it and this device itself sent `existing: "overwrite"` (the server's report of the option is not trusted). Any other value SHALL not be written and SHALL be counted. A value the device wrote SHALL leave the device only as ciphertext: it SHALL be sealed at upload with the account key, and its project SHALL then stay sealed on that device (`end-to-end-encryption`, "Personal projects stay sealed on the device"). For an updated item it SHALL write only values that differ from the ones it holds. It SHALL write an item's values only once it holds the item's row from sync, so the item's project decides as usual whether the value is sealed (a shared project stays plaintext for every member). The values SHALL be kept on the device before the import request is sent, under a random token, new for every start attempt, that the request carries as the option `clientToken`, stored with the job; a device SHALL find its job again only by that token, and a retry SHALL keep the records of earlier attempts. Until every kept value is written or counted, they SHALL wait there, survive a reload (also one before the request answered) and be written when the person comes back to the Import screen, by one screen or tab at a time; the screen SHALL say that the text is still being written and SHALL look again for rows that have not arrived with growing pauses of at most half a minute. A value the device cannot write (larger than the encrypted field limit) SHALL be counted. When the job is undone, the device SHALL discard the values it has not written. On an account without encryption, and for every other format, the import SHALL be unchanged.

Offline, the content phase waits like any import; its writes are ordinary operations, queued while offline and converging under last-writer-wins like any edit.

#### Scenario: The server receives no content
- **WHEN** an unlocked device of an encrypted account previews and imports a readable JSON export with the task "Dentist", its note "Bring the X-rays", a custom text value and a comment
- **THEN** neither upload contains any of those texts, and no operation the server stores for the job carries one

#### Scenario: Content arrives sealed
- **WHEN** that job finishes and the device has synced its rows
- **THEN** the device writes the title, the note, the custom value and the comment body, each uploaded as a ciphertext envelope bound to its entity, id and field, and every device of the account shows "Dentist"

#### Scenario: Left out and counted
- **WHEN** the file holds 2 routines, 3 attachments and 1 guest reply
- **THEN** the preview lists them as skipped with their reasons, and none is created

#### Scenario: Coordinates only
- **WHEN** the file holds a place whose coordinates are `{"lat":45.46,"lon":9.19}` and a task whose location has only coordinates
- **THEN** neither is uploaded, and both arrive as ciphertext written by the device

#### Scenario: A server that lures the text
- **WHEN** the server lists an item as updated for a job the device did not send with overwrite (even when the server reports overwrite), lists again as created an item whose title the person has since edited, or sends a membership that makes the file's own project shared, also for an overwrite
- **THEN** the device writes nothing to it, the edited title stays, and the values are counted

#### Scenario: Import content stays sealed until the upload
- **WHEN** the file's project changes scope after the device wrote the content but before it uploaded it
- **THEN** every value of the import is uploaded as ciphertext, the device still shows it, and later edits in that project are uploaded as ciphertext too

#### Scenario: Content the server did not choose
- **WHEN** the server's item list names an entity id the file does not name for that row, or an item the job only skipped
- **THEN** the device writes nothing to it and counts the value

#### Scenario: Interrupted content phase
- **WHEN** the page is reloaded after the job finished but before the device wrote the content
- **THEN** the Import screen says the text is still being written and writes it, and every value is written once

#### Scenario: Failed job
- **WHEN** a job ends `failed` after writing part of the file
- **THEN** the device writes the content of the items the job wrote, counts the rest, and undo removes what was written

#### Scenario: Undo
- **WHEN** a person undoes a finished job whose content the device wrote
- **THEN** the items it created, content included, are in the Trash on every device, and a device that had not written the content yet discards it

#### Scenario: Plain account unchanged
- **WHEN** an account without encryption imports the same file
- **THEN** the upload is the file as chosen, no `content` option is sent, and the server writes the titles as before

#### Scenario: Wrong format with device content
- **WHEN** a request with `content: "device"` uploads a CSV file
- **THEN** the response is 400 `invalid_input` and no job is created

### Requirement: Import job items
`GET /api/v1/import/jobs/{id}/items` SHALL return the items the job wrote, one per entity, as `{items: [{sourceId, entity, entityId, action}]}` with action `created` or `updated`. Only the job's owner SHALL read them. The response carries ids and kinds only, never content. It reads stored records and works whatever the job's status.

#### Scenario: The owner reads the map
- **WHEN** the owner of a finished own-export job with 3 tasks and 1 project reads its items
- **THEN** the response lists 4 items with their source ids, kinds, entity ids and `created`

#### Scenario: Another account's job
- **WHEN** another account reads the items of that job
- **THEN** the response is 404 `not_found`

#### Scenario: Signed out
- **WHEN** the route is requested without credentials
- **THEN** the response is 401 `unauthorized`

### Requirement: TickTick habits

The importer SHALL read TickTick's habit export, an Excel workbook (`.xlsx`) with one sheet per habit, as the format `ticktick-habits`, with no dependency beyond the standard library and within the ZIP limits. Each habit sheet SHALL become a habit with the same name, its frequency as the schedule (or a weekly or monthly target, also when written as TickTick writes it, "every week 3 days"), an amount goal above 1 a day as an amount habit, and an archived habit graduated. A quote of `null` SHALL be no description. Each log day SHALL become the record the app writes when a day is logged: completed at the logged time, skipped when not achieved, the day's amount as a tally for an amount habit, and mood and log text as the day's note. Reminders and sections SHALL NOT be imported, and the preview SHALL say that reminders are not. Every write SHALL go through the operation log of the import job, so devices that are offline receive the habits on their next sync and converge, and undo removes the habits with their history.

#### Scenario: A habit with its history

- **WHEN** a person imports a habit export whose habit was done on the last two days, today included
- **THEN** the habit exists with a two-day streak and its next date is tomorrow

#### Scenario: Archived habit

- **WHEN** a sheet's habit status is ARCHIVED
- **THEN** the habit is imported graduated, with its done, skipped and missed days

#### Scenario: Amount habit

- **WHEN** a habit's goal is 8 Glass/day and a day logged 5 check-ins without completing
- **THEN** the habit has an amount of 8 glass and that day reads as partial with 5

#### Scenario: TickTick's weekly target

- **WHEN** a sheet's frequency is "every week 3 days" and its quote is "null"
- **THEN** the habit has a target of 3 a week, no description and no warning

#### Scenario: Another workbook

- **WHEN** a person uploads an Excel workbook with no habit sheets
- **THEN** the import is refused with `400 invalid_file` and nothing is written

#### Scenario: Importing the same file again

- **WHEN** a person imports the same habit export twice
- **THEN** the second preview skips every habit as already imported

### Requirement: OmniFocus backup structure and attributes
The server SHALL import OmniFocus's backup or database package as the named format `omnifocus-backup`: a ZIP of a `.ofocus-backup` or `.ofocus` package, whose transaction archives are named `<14 digits>=…zip` and each hold a `contents.xml` in the namespace `http://www.omnigroup.com/namespace/OmniFocus/v2`, or a single such `contents.xml`. It SHALL be detected by that layout or that namespace. Transactions SHALL be applied in name order, honouring `add`, `update` and `delete` and ignoring `reference`. The mapping SHALL be:
- folders to projects, nested folders and the projects in a folder to its sub-projects;
- projects to projects (done or dropped ones archived with a warning, on-hold ones active with a warning);
- actions and action groups to tasks and subtasks in their project, actions in the Inbox to the Inbox or the target project;
- the order of folders, projects and actions within each level kept as OmniFocus ranks it;
- the context and every tag of an action to labels;
- `start` to the start date, `due` to the due date and time, `planned` to the due date with `due` then the deadline, `completed` to `completed_at`, a dropped action completed with a warning;
- `estimated-minutes` to the estimate, `flagged` to priority 1, the note's text to the description;
- `repetition-rule` to a recurrence rule, "after completion" when the repetition method repeats from completion; a rule that cannot be expressed SHALL leave the task without a repeat and warn with the rule.

The source id SHALL be the OmniFocus id, so importing a newer backup skips what was imported. Choosing `omnifocus-csv` for a backup, or `omnifocus-backup` for a CSV export, SHALL read the file in the format it is. Imports run on the server and write ordinary ops, so offline behaviour and convergence are those of any import.

#### Scenario: Folders, projects and order
- **WHEN** a backup has folder "Work" holding project "Launch" with actions ranked "Write copy", "Review", "Ship", and the XML lists them in another order
- **THEN** "Launch" is created as a sub-project of "Work" and its tasks are in the order "Write copy", "Review", "Ship"

#### Scenario: Repeats
- **WHEN** an action has `repetition-rule` `FREQ=WEEKLY;INTERVAL=2` with method `fixed`, and another `FREQ=DAILY` with method `start-after-completion`
- **THEN** the first task repeats every 2 weeks and the second every day after completion

#### Scenario: Later transactions win
- **WHEN** the master names an action "Draft" and a later dated transaction updates it to "Final draft" and deletes another action
- **THEN** the import creates "Final draft" and not the deleted action

#### Scenario: Format chosen for the other OmniFocus file
- **WHEN** someone picks OmniFocus in "Switching from…" (format `omnifocus-csv`) and uploads a compressed backup
- **THEN** the preview reports `omnifocus-backup` and reads its folders and repeats

#### Scenario: Re-import of a newer backup
- **WHEN** a backup was imported and a newer backup of the same database is imported
- **THEN** the items already imported are reported as `skip` with reason `already_imported`

### Requirement: OmniFocus backup limits
An OmniFocus backup SHALL be read in memory under the archive limits: at most 1,000 entries in the outer archive and in each inner one, and all archives together unpacked to at most ten times the upload limit, counted while reading. Unsafe entry names SHALL be refused. The XML SHALL be refused when it has a document type declaration, is nested more than 64 elements deep or is not well formed, and entity references other than the predefined five SHALL not be expanded. A package that is encrypted SHALL be refused with a message telling how to export a readable backup. A refused file SHALL write nothing and create no job.

#### Scenario: Archive bomb
- **WHEN** a backup ZIP holds a transaction ZIP that unpacks past ten times the upload limit
- **THEN** the preview fails saying the archive is too large when unpacked, and nothing is imported

#### Scenario: Entity expansion
- **WHEN** a `contents.xml` declares a DOCTYPE with entities
- **THEN** the preview fails as an unreadable file and no entity is expanded

#### Scenario: Encrypted database
- **WHEN** the uploaded package holds an `encrypted` file or transactions that are not ZIP archives
- **THEN** the preview fails saying the database is encrypted and how to export a backup document

### Requirement: Default reminders on imported tasks
A task the importer creates from another app's file SHALL get the importing person's default reminder by the rule of "Default reminder when a task gets a due date": when it has a due date, its source gave it no relative reminder, and it is neither completed nor a habit. The firing time SHALL be computed in the time zone chosen for the import. A default reminder whose firing time lies before the import SHALL be created with `dismissed_at` set to the import time, so no notification is sent for it. A task from an OpenTodo export SHALL keep only the reminders of its file. The reminder SHALL be written as operations of the import, reach every device by sync and converge like any reminder, and undoing the import SHALL remove it.

#### Scenario: Dated task from Todoist
- **WHEN** "Tasks with a time" is "30 minutes before" and a Todoist task due 2030-03-04 at 10:00 with no reminder is imported in Europe/Berlin
- **THEN** the task has one relative reminder with `offset_minutes` -30 that fires at 09:30 Berlin time on that day

#### Scenario: Overdue task
- **WHEN** a task due on a past date is imported while a default for tasks with a date is set
- **THEN** its default reminder is created dismissed and no notification is sent

#### Scenario: Source reminder kept alone
- **WHEN** an imported task carries a reminder 5 minutes before its due time
- **THEN** it has only that reminder

#### Scenario: No default set
- **WHEN** the person has no default reminder and imports dated tasks
- **THEN** only the reminders of the file are created

### Requirement: Default reminders for a past import
`POST /api/v1/import/jobs/{id}/reminders` SHALL give the person's default reminder to each task that one of the caller's finished imports created and that is live, open, not a habit, has a due date and has never had a reminder, live or deleted, computed in the time zone of that import, with a firing time already past created dismissed. It SHALL answer `{tasks}`, the number of tasks that got one, write through the operation log, record the reminders with the import so undoing it removes them, and add none when called again. It SHALL need a signed-in session or token (401 without), answer 404 for an unknown job or another account's job and 409 while the caller runs another import or undo, and be refused on the public demo. Settings → Import → Past imports SHALL offer **Add reminders** on a finished import that created tasks while a default reminder is set, behind a confirmation, and say how many tasks got one. The action needs the server; the reminders reach the person's devices by sync.

#### Scenario: Tasks imported before the fix
- **WHEN** a Todoist import created dated tasks with no reminder and the person, with a default set, chooses Add reminders on it
- **THEN** each open dated task of that import gets the default reminder, the ones due in the past dismissed, and the screen says how many

#### Scenario: Reminder removed on purpose
- **WHEN** the person deleted the reminder of an imported task and then chooses Add reminders on its import
- **THEN** that task stays without a reminder

#### Scenario: Twice
- **WHEN** Add reminders runs a second time on the same import
- **THEN** it adds no reminder and answers `{tasks: 0}`

#### Scenario: Another account's import
- **WHEN** a signed-in person calls the route with the id of another account's import
- **THEN** it is refused with 404 `not_found` and nothing is written

#### Scenario: Unauthenticated request
- **WHEN** a request without a session or token calls `POST /api/v1/import/jobs/{id}/reminders`
- **THEN** it is refused with 401 and nothing is written

### Requirement: Loop Habit Tracker habits
The import SHALL read Loop Habit Tracker's CSV export, a ZIP with `Habits.csv` and a folder of `Checkmarks.csv` per habit, as the `loop-habits` format, recognised without choosing it. Each habit SHALL become a habit with its description, its frequency as a rule or a target per week or month, its amount and unit when measurable, graduated when archived. Done days SHALL become check-ins, skipped days skips, measurable days their amounts, and notes the day's note; days marked not done or automatic SHALL bring nothing, and a note on such a day SHALL be named in the preview, as SHALL a frequency or a goal that cannot be kept. A habit already imported from Loop SHALL be skipped. The file SHALL be read within the import's limits, with no outside program or request.

#### Scenario: A Loop export
- **WHEN** the person imports Loop's export with a habit done twice and skipped once
- **THEN** the habit has two done days and one skipped day, and importing again skips it
