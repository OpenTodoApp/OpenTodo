---
title: Import formats
summary: "Every import format in detail: your own export, CSV and other apps' JSON exports, mapping rules, duplicates and undo."
audience: user
section: Reference
specs: [data-import, notes-import]
screens: []
order: 60
---
# Import formats

OpenTodo imports tasks, projects, sections, recurrence rules and reminders from files: its own JSON export (for moving between instances or recovering), CSV from a spreadsheet or a script, the JSON exports of other task managers, and iCalendar (`.ics`) files of tasks such as a Nextcloud Tasks export. Open **Settings → Data → Import data** in the web app (or press `g` then `Shift+I`), run [`ot import`](cli.md#import), or drive the same endpoints from a script; see [API](#api) below.

Every import works in two steps:

1. **Preview.** The server reads the file and reports, row by row, what would happen: `create`, `update`, `skip` (with a reason) or `error` (with the row number and the reason), with totals that also count new sections, recurring tasks and reminders, and file-level notes (for example comments by other people that are not imported). Nothing is written.
2. **Import.** The server runs the import as a background job. Every created or changed field becomes an ordinary operation in the op log, stamped with server time and the device id `import`, so every device receives the imported data on its next sync under the usual last-writer-wins rules. A whole import can be undone later.

Import runs on the server, so it needs a connection: the Import screen disables the file picker while offline and keeps showing the last loaded job list.

## Formats

The format is detected from the content, in this order; the preview shows what was detected and the `format` option overrides it.

| Format id | Recognised by | Notes |
| --- | --- | --- |
| `opentodo` | a top-level `"format": "opentodo-export"` | Exact round trip, see below |
| `tududi-db` | a SQLite database with Tududi's `tasks`, `projects`, `areas`, `tags` and `tasks_tags` tables | a copy of Tududi's `production.sqlite3`, see [Tududi](#tududi-tududi-db) |
| `things-db` | a SQLite database with Things 3's tables | a copy of Things' `main.sqlite`, see [Things](#things-database-things-db) |
| `google-tasks-json` | `"kind": "tasks#taskLists"`, or `items` of kind `tasks#taskList` | Google Takeout's `Tasks.json`, see [Google Tasks](#google-tasks-google-tasks-json) |
| `trello-json` | top-level `id`, `name` and `lists`, `cards`, `checklists` arrays | one Trello board, see [Trello](#trello-trello-json) |
| `microsoft-todo-json` | lists with `wellknownListName`, or with `tasks` that have `importance` and `dueDateTime` or `isReminderOn` | written by a PowerShell script, see [Microsoft To Do](#microsoft-to-do-microsoft-todo-json) |
| `apple-reminders-json` | an array whose every element has `identifier` and `isCompleted` | written by a Shortcut, see [Apple Reminders](#apple-reminders-apple-reminders-json) |
| `anydo-json` | `categories` and `tasks` arrays, tasks with `categoryId` and `status` | Any.do's data request, see [Any.do](#anydo-anydo-json) |
| `super-productivity-json` | top-level (or `data`-level) `task` and `project` objects, each with `ids` and `entities` | Super Productivity's backup, see [Super Productivity](#super-productivity-super-productivity-json) |
| `vikunja-export` | a ZIP with `VERSION` and a `data.json` array of projects with `id`, `title`, `tasks` and `hex_color` (or that `data.json` alone) | Vikunja's data export, see [Vikunja](#vikunja-vikunja-export) |
| `ics` | a file that starts with `BEGIN:VCALENDAR` | an iCalendar file of tasks (Nextcloud Tasks, Thunderbird, Tasks.org), see [iCalendar](#icalendar-ics) |
| `json-items` | top-level `items` and `projects` arrays | "projects / sections / items" backups |
| `json-lists` | a top-level `lists` array | lists of tasks; each list becomes a project |
| `json-generic` | a top-level array of objects, or a `tasks` array | a generic task list |
| `todoist-csv` | a header starting with `TYPE` and containing `CONTENT`, `PRIORITY`, `INDENT` | one project exported from Todoist, see [Todoist](#todoist-todoist-csv-todoist-backup) |
| `todoist-backup` | a ZIP of `todoist-csv` files | Todoist's backup of every project |
| `ticktick-csv` | a preamble starting with `Date:`, then a `Folder Name, List Name, Title, Kind` header | TickTick's CSV backup, see [TickTick](#ticktick-ticktick-csv) |
| `ticktick-habits` | an Excel workbook (`.xlsx`) | TickTick's habit export, see [TickTick habits](#ticktick-habits-ticktick-habits) |
| `loop-habits` | a ZIP with Loop's `Habits.csv` | Loop Habit Tracker's CSV export, see [Loop Habit Tracker](#loop-habit-tracker-loop-habits) |
| `linear-csv` | a header with `ID`, `Team`, `Title`, `Status`, `Priority` and `UUID` | Linear's workspace export, see [Linear](#linear-linear-csv) |
| `notion-csv` | a ZIP whose CSV files are named `<database> <32 hex>.csv` (or `…_all.csv`); never a bare CSV, which can still be imported by choosing the format | Notion's Markdown & CSV export, see [Notion](#notion-notion-csv) |
| `omnifocus-backup` | a ZIP of a `.ofocus-backup` or `.ofocus` folder (transaction files named `<14 digits>=…zip`), or one `contents.xml` in the OmniFocus v2 namespace | OmniFocus's backup, see [OmniFocus backup](#omnifocus-backup-omnifocus-backup) |
| `omnifocus-csv` | a header starting `Task ID`, `Type`, `Name`, `Status`, `Project` with a `Context` or `Tags` column (UTF-8 or UTF-16) | OmniFocus's CSV export, see [OmniFocus](#omnifocus-omnifocus-csv) |
| `asana-csv` | a header with `Task ID`, `Created At`, `Completed At`, `Last Modified`, `Name`, `Section/Column`, `Assignee`, `Due Date` and `Parent task` | one Asana project, see [Asana](#asana-asana-csv) |
| `csv` | a header row with a `title` column | the documented columns below |
| `enex` | `<en-export` near the start | an Evernote export, as notes, see [Notes from other apps](#notes-from-other-apps-markdown-notes-enex) |
| `markdown-notes` | a ZIP of `.md` files, or one file named `.md` or `.markdown` (never by content alone) | Obsidian, Bear, Apple Notes through an exporter, any folder of Markdown files, as notes, see [Notes from other apps](#notes-from-other-apps-markdown-notes-enex) |

**ZIP files.** A ZIP whose files are all of one format is imported as one job, one preview and one undo; each preview row shows the file it came from. Folders, `__MACOSX/` and hidden files are skipped. An archive with more than 1,000 files, mixed formats, an unsafe file name, or more than ten times the upload limit when unpacked is refused with `400 invalid_file` before anything is written. A zipped `Things Database.thingsdatabase` folder is read as a [Things database](#things-database-things-db). A Vikunja export ZIP is read as one [Vikunja export](#vikunja-vikunja-export), with its attachment files. A ZIP holding a Tududi database is read as a [Tududi database](#tududi-tududi-db). A ZIP with Notion's database CSVs is read as a [Notion export](#notion-notion-csv). A zipped OmniFocus backup folder is read as one [OmniFocus backup](#omnifocus-backup-omnifocus-backup).

A file matching none of these is refused with `400 unsupported_format`, naming the supported formats. If a JSON export from another app is not recognised, convert it to the CSV columns below; every field the data model holds can be expressed there.

### Own export (`opentodo`)

The file from **Settings → Data → Download export** or `GET /api/v1/export`. Labels, projects (with their sub-project tree), sections, custom field definitions (`fields`, deleted ones included), tasks (with subtasks, completion, tombstones and their `fields` values), reminders and saved views are recreated with their original ids and field values, so importing an export into an empty account and exporting again gives an equivalent file (other people's comments aside, see below).

Because ids are kept, nothing needs remapping: a task's `section_id`, a recurring series and its occurrence records (`series_id`, whose ids are derived from the series id), a reminder's `task_id`, a task's `blocked_by` and a dashboard's `panels` all point at the same entities as before. Every task field is carried: `recurrence` (stored in canonical form, for example `Every  Monday` becomes `every monday`), `series_id`, `section_id`, `notes_doc` (rich-text notes), `due` including a zoned `tz`, `estimate_minutes`, `ical_extra`, `origin` (where the task came from, unchanged) and every custom field value in `fields`, including values of definitions that were deleted or belong to another project. The preview counts the definitions it creates as `fields`.

What is handled differently, and why:

- **Your comments come back; other people's do not.** A comment keeps its author, and the sync engine only accepts comments whose `author_id` is the account writing them, so the import brings back the comments you wrote (`author_id` is your account): with their ids, text, threads, times, edits and deletions, and your own reactions. Mentions are kept for people who are still members of the task's shared project (none on a personal task); a comment that was not already here notifies them again, like a new comment. Comments by other accounts are skipped, and so are a guest's replies through a task page you no longer have; the preview counts them in one note ("12 comments imported, 3 by other people not imported"). A reply to a comment that is not imported becomes a top-level comment. A comment you already have (same id) is skipped, so importing the same file again adds nothing twice. An import creates at most 5,000 comments; import the file again for the rest, and replies to those find their thread again. Exporting from another server and importing here brings no comments back, as your account there is a different account.
- **Assignees** are kept only when they are you (a restore into the same account). Any other `assignee_id` names an account that is not a member here, so it is dropped with a warning on the task.
- **Reminders** keep their `delivered_at` and `dismissed_at`, so a reminder that already went off stays quiet. A live reminder whose time has already passed and that was neither delivered nor dismissed for that time is imported **dismissed at import time** (with a warning), so restoring an old export does not push a burst of stale notifications. Future reminders fire normally. A reminder whose task is neither in the file nor in your account is an error row.
- **Attachments** keep their ids, names and types and become yours: `author_id` is rewritten to you, `comment_id` is kept when that comment comes back as yours on the same task, and cleared otherwise, and `uploaded_at` is set by the server once the file is stored. Links are always imported. A file needs the ZIP export (`GET /api/v1/export?format=zip`): the importer reads `export.json` and the files under `attachments/<id>/<name>`, checks each file against its `size` and `sha256`, and applies the server's per-file limit and your attachments total; a file that does not fit is left out and listed among the job's errors, and so is a file whose id names a file already stored on the server for an attachment you do not have. From the JSON alone, file attachments are skipped and the preview says how many ("3 file attachments are not imported").
- The read-only `role` and `owner_id` the export adds to shared projects are not data and are skipped silently; the end-to-end encryption key record is not imported.

A **template file** is an own export with one more top-level key, `"template": {"day": "YYYY-MM-DD"}`, written by **Save as template…** (OpenSpec `project-templates`). Import treats it like any export (it creates the contents once, with the file's ids and dates) and adds a note to the preview pointing to **From a template…**, which makes a fresh copy on the device with new ids and dates moved so `template.day` lands on the chosen start day. A file without `template` (such as the downloads on the website) uses the date of `exportedAt` as its reference day there. See [Templates](import-export.md#templates).

**Into an encrypted account.** With [end-to-end encryption](e2ee.md#exports) on, the web app imports an own JSON export (such as the readable copy) in two steps, so the server never receives its text. Your device reads the file and uploads it without its content: titles, names, notes, comments, custom text values and the other [encrypted fields](e2ee.md#what-is-encrypted-what-is-not). The server imports the rest as described here and lists what it wrote. Your device then writes the text itself, encrypted, to those items. Routines, attachments and guest replies are left out, because their text can't be added after the server creates them; the preview counts them. Keep the Import screen open until it says **Text written on this device.** If you leave it earlier, the text is written the next time you open it on the same device. Undo removes the text with the items. The ZIP export and other apps' files still send their text to the server in plaintext.

When an id already exists in the account the row is skipped (`exists`), unless the `existing` option is `overwrite`: then only fields whose value differs are written (`update`), and fields that are unchanged keep their original clock, so a concurrent edit on a device is not clobbered needlessly. An entity that is deleted in the account is never resurrected (`skip`, reason `deleted`). Fields unknown to this server version are dropped with a warning.

### Todoist (`todoist-csv`, `todoist-backup`)

**Without a backup:** Todoist's backups need Premium, but every account can create an API token. Choose **Switch from: Todoist**, then **Or import with a Todoist API token**: in Todoist open Settings → Integrations → Developer, copy the token, paste it and choose **Fetch from Todoist**. OpenTodo asks Todoist once for your projects, sections, labels, tasks and their comments (`POST /api/v1/import/todoist`) and previews the answer like a file (`json-items`), with the same options and Undo. The token is used for that one request and never stored. Comments join the end of their task's notes; completed tasks are not part of Todoist's answer and are not imported this way.

Todoist exports one project as CSV from the project's menu, and keeps backups of every project as a ZIP in its settings (Backups). The backup is the better choice: its file names carry the project names (`Work [2203306141].csv`), so projects keep their names. A single CSV does not name its project, so its tasks go to the target project.

| Todoist | Becomes |
| --- | --- |
| each file in the backup | a project (the `Inbox` file goes to your Inbox or the target project) |
| `meta` row `view_style=board` | the project opens as a board on the device that imports it |
| `section` row | a section of the project |
| `task` row, `INDENT` 1, 2, 3 … | a task; deeper indents are subtasks of the task above |
| `PRIORITY` 1–4 | priority p1–p4 (1 is Todoist's red flag) |
| `@label` in `CONTENT` | a label, removed from the title |
| `DESCRIPTION` | the description |
| `DATE` with `DATE_LANG` | the due date (and time); recurring dates become a rule, see below |
| `DURATION` in minutes | the estimate |
| `REMINDER_OFFSET` / `REMINDER_DATE` | a relative or absolute reminder (an absolute one in the row's `TIMEZONE`) |
| `note` row | a comment on the task above it, written by you, in the file's order; the comment starts with the original author and time (`**Pete** · 2023-11-01 16:08 UTC`), then the note. Without `AUTHOR` or a readable `DATE` that part is left out, and without both the comment is the note alone. Past 5,000 comments in one import the note goes into the task's description under "Comments" instead; a note too long for a comment (64 KB) keeps its first line and has its text cut to fit; the preview says how many of each, once |
| `DEADLINE` | the task's [deadline](tasks-and-projects.md#deadlines), read with `DEADLINE_LANG` like `DATE`; a value that cannot be read is kept as a "Deadline: …" line in the description (with a warning) |
| `RESPONSIBLE` | dropped with a warning |
| the row itself | the task's [origin](capture.md#where-a-task-came-from), `{kind: "import", provider: "todoist", id}` with the source id the importer remembers for duplicates (`origin: todoist`) |

`DATE` is the text Todoist showed, in the language named by `DATE_LANG` (English, German, French, Italian, Spanish, Portuguese, Dutch or Chinese): `Oct 21`, `21 Okt.`, `21 de octubre de 2027 15:00`, `11月21日 下午3点`, `tomorrow`, `every monday`, `jeden Montag`, `alle 2 Wochen`, `每周五`, `每3个月`. Chinese is read in Simplified and Traditional characters, with or without spaces. A date without a year takes the year of the export (the newest file time in the backup, otherwise the day you import). A recurring date becomes a rule whose first date is the next occurrence, at its time when it has one (`every friday at 9am`); `starting Jan 5` sets that first date, `every!` counts from completion, and `every 3 months on the 15th` starts on the next 15th. A date that cannot be read leaves the task without a due date and adds a warning quoting it.

### TickTick (`ticktick-csv`)

TickTick's backup is one CSV, created from its settings (Backup). It starts with a few lines of metadata (the export date, the version and a status legend) before the header; the importer skips them.

| TickTick | Becomes |
| --- | --- |
| `Folder Name` | a parent project |
| `List Name` | a project inside its folder (`Inbox` goes to your Inbox or the target project) |
| `View Mode` `kanban` | the project opens as a board on the importing device |
| `Column Name` | the section |
| `Kind` `CHECKLIST` with items in `Content` | a task with one subtask per item (`▫` open, `▪` checked); text outside the items is the description. Checked items, and every item of a completed or abandoned task, are completed |
| `parentId` | the parent task |
| `Tags` | labels |
| `Content` | the description |
| `Priority` 5 / 3 / 1 / 0 | p1 / p2 / p3 / p4 |
| `Due Date`, `Is All Day`, `Is Floating`, `Timezone` | the due date (and time) as you saw it in TickTick |
| `Reminder` | reminders (for example `-PT15M`); on an all-day task the trigger counts from midnight, so `PT9H` fires at 09:00 on the day |
| `Repeat` (RRULE) | a recurrence rule, when the grammar can express it |
| `Status` 2 / -1 | completed / completed with the label `canceled` (abandoned) |
| `taskId` | the task's origin, `{kind: "import", provider: "ticktick", id: <taskId>}` (`origin: ticktick`); a checklist item's id is its task's id with `:item:<n>` |

### TickTick habits (`ticktick-habits`)

TickTick exports habits separately, as an Excel workbook with one sheet per habit. Each sheet starts with the habit's details (`Habit Name`, `Habit Status`, `Goal`, `Frequency`, …), then a log with the columns `Date`, `Time`, `Status`, `Total check-ins`, `Mood` and `Habit Log`. The workbook is read on the server with no outside program; it is unpacked under the ZIP limits above. Every sheet becomes a [habit](habits.md) in your Inbox or the target project, with its log:

| TickTick | Becomes |
| --- | --- |
| `Habit Name` | the habit's name; a habit already imported from TickTick is skipped |
| `Quote` | the description (`null` is none) |
| `Frequency` `every day`, or a rule OpenTodo can express | the habit's schedule |
| `Frequency` with a number of days per week or month, such as `every week 3 days` | a target, for example 3 a week |
| another `Frequency` | every day, with a warning |
| `Goal` above 1 a day, for example `8 Glass/day` | an amount habit (8 glass); `Count` is no unit |
| `Habit Status` `ARCHIVED` | a graduated habit, with its history |
| `Reminder` | not imported; the preview says so |
| `Section` | not imported |
| a log row `Completed` | a done day, at the logged time |
| a log row not completed | a skipped day; for an amount habit with check-ins, a partial day |
| `Total check-ins` | the day's amount of an amount habit |
| `Mood`, `Habit Log` | the day's note |

TickTick leaves two settings out of the export: how much one check-in counts (200 ml of a 2000 ml goal) and an end after a number of days, so neither is imported.

### Loop Habit Tracker (`loop-habits`)

Loop (Android) exports from **Settings → Export as CSV**: a ZIP with `Habits.csv` and, for each habit, a folder with its `Checkmarks.csv`. Upload the ZIP as it is. Every habit becomes a [habit](habits.md) with its history:

| Loop | Becomes |
| --- | --- |
| `Name` | the habit's name; a habit already imported from Loop is skipped |
| `Description`, else `Question` | the description |
| once a day, or once every few days | every day, or every N days |
| a number of times per week or month | a target, for example 3 a week |
| another frequency | every day, with a warning |
| a measurable habit (`NUMERICAL`) | an amount habit with its unit and target; an "at most" target and a target over several days come in as a day's goal, with a warning |
| `Archived?` `true` | a graduated habit, with its history |
| a day marked done (`YES_MANUAL`) | a done day |
| a day skipped (`SKIP`) | a skipped day |
| a measurable day | the day's amount; done when it reaches the target |
| a day marked not done, or left automatic | nothing, as in OpenTodo; a note on such a day is named in the preview |
| `Notes` | the day's note |

Loop's CSV export has no reminders and its colours are not OpenTodo's, so neither is imported.

The habit's next date is today, or the next scheduled day when today is already logged. Days after today are left out. Undo removes the habits with their log.

### Linear (`linear-csv`)

Linear exports a workspace's issues as CSV from its workspace settings (Import / Export).

| Linear | Becomes |
| --- | --- |
| `Project` (or `Team` when there is none) | a project, which opens as a board on the importing device |
| `Status` | a section, in the order statuses first appear, so the board shows the same columns |
| `Title`, `Description` | the title, and the description starting with the issue identifier (`ENG-123`) |
| `ID` | also the task's origin, `{kind: "issue", provider: "linear", id: "ENG-123"}`: the row shows an `ENG-123` chip without a link (the export has no URLs) and `origin: linear` lists it |
| `Priority` Urgent / High / Medium / Low / No priority | p1 / p2 / p3 / p4 / p4 |
| `Labels` | labels |
| `Due Date` | the due date |
| `Parent issue` | the parent task |
| `Completed` / `Canceled` | completed / completed with the label `canceled` |
| `Assignee` | kept when it is your own email address, otherwise dropped with a warning |
| `Blocked by` | the issues it waits for become [Blocked by](tasks-and-projects.md#wait-for-another-task), when they are in the same file; others are dropped with a warning |
| `Estimate` | a number [custom field](#custom-fields) "Estimate" on the project |
| cycles, milestones, initiatives, SLA, `Related to`, `Duplicate of` | dropped with a warning |

### Things database (`things-db`)

Things 3 has no export, but its database can be copied, as Cultured Code's support article "Accessing the Things database" explains. Quit Things first. On a Mac, open `~/Library/Group Containers/JLMPQHK86H.com.culturedcode.ThingsMac/`, then the `ThingsData-…` folder, and copy `Things Database.thingsdatabase`. Upload its `main.sqlite` (right-click the folder and choose **Show Package Contents**), or a ZIP of the whole folder. On iPhone or iPad the article describes a diagnostics code that sends `Things Database.aar`. In the Files app, tap it to unpack it into the same folder, long-press the folder and choose **Compress**, then upload the ZIP.

The file is read from a private copy on the server, read-only, using only Things' own tables, and deleted after the preview or import. A SQLite file that is not a Things database is refused with `400 invalid_file`, and so is one whose Things tables compute values while they are read (generated columns or virtual tables, which Things never uses) or hold a value over 1 MB. Reading the file stops after 30 seconds.

| Things | Becomes |
| --- | --- |
| area | a parent project |
| project | a project inside its area; a completed or canceled one is [archived](archived-projects.md) |
| heading | a section of its project |
| to-do | a task in its project (or area, or your Inbox) |
| checklist item | a subtask; checked items are completed |
| tag (nested tags as `parent/child`) | a label |
| notes | the description |
| start date ("When") | the due date; a reminder time becomes a reminder |
| repeating to-do | a recurrence rule, when the grammar can express it |
| completed / canceled | completed / completed with the label `canceled` |
| deadline | the task's deadline |
| Someday | the task is [parked](tasks-and-projects.md#when-a-task-starts) (a Someday to-do that also has a date keeps the date, with a warning) |
| This Evening | the task's evening flag |
| trashed items | skipped |
| the to-do's or checklist item's uuid | the task's origin, `{kind: "import", provider: "things", id: <uuid>}` (`origin: things`) |

### Google Tasks (`google-tasks-json`)

Google Takeout exports Google Tasks as `Tasks.json` (choose only **Tasks** at takeout.google.com).

| Google Tasks | Becomes |
| --- | --- |
| list | a project (`My Tasks`, the default list, goes to your Inbox or the target project) |
| `title`, `notes` | the title and the description |
| `parent` | the parent task |
| `due` | the due date, exactly as shown in Google Tasks (the file holds no time) |
| `status` `completed`, `completed` | completed, at that time |
| `links` | link attachments |
| `deleted` items | skipped, with a note |
| `id` | the task's origin, `{kind: "import", provider: "google-tasks", id: <id>}` |

The file has no priorities, labels, reminders or recurrence, so none are created.

### Trello (`trello-json`)

Trello exports one board as JSON from the board menu (**Print, export and share → Export as JSON**). A ZIP of several board files imports them in one job.

| Trello | Becomes |
| --- | --- |
| board | a project, which opens as a board on the importing device |
| list (open or archived, in board order) | a section |
| card `name`, `desc` | the title and the description |
| labels | labels, by name, or by colour when unnamed |
| `due` (with its time), `start` | the due date and time in the import's time zone, the start date |
| `dueComplete`, archived card, card in an archived list | completed |
| checklist items | subtasks; checked items are completed |
| comments | appended to the description under "Comments", with author and date (warning: their authors are not kept) |
| link attachments | link attachments; uploaded files are not in the export and are dropped with a warning |
| members | the card stays assigned when one member is you (by name or username); others are dropped with a warning |
| custom fields (number, text, checkbox, date, list) | [custom fields](#custom-fields) of the same type, list as a choice |
| `id`, `shortUrl` | the task's origin, with a link to the card |

### Notion (`notion-csv`)

Notion exports a page with its databases as a ZIP from **••• → Export → Markdown & CSV** (see the [Notion guide](switch/notion.md)). Each database is a CSV named `<database> <32 hex id>.csv`; newer exports add `<database> <id>_all.csv` with every row and column, which is read instead. Each row's page is `<title> <id>.md` in a folder named after the database. A ZIP of `…-Part-N.zip` files is unpacked one level. A CSV uploaded alone is never detected as Notion's (it looks like any spreadsheet); choose `notion-csv` to read it as one database named after the file, without pages.

Notion's columns are the database's own properties, so the preview proposes one column per role and returns the choice in `columns.roles` (see [API](api.md#import)); the `columns` option changes it. The first column is always the title.

| Role | Guessed from the column name (any case, emoji ignored) | Then from the values | Becomes |
| --- | --- | --- | --- |
| `status` | Status, Done, Completed, State, Erledigt, Fait, Statut, Fatto, Stato, Hecho, Estado, Feito … | a column of only `Yes`/`No` | completed when the value is Done, Complete, Completed, Archived, Closed or `Yes` (and their translations) |
| `due` | Due, Due date, Deadline, Fällig, Échéance, Scadenza, Vencimiento, Prazo, then Date, Datum, Data, Fecha | a column of only dates (not created or edited times) | the due date, with its time; a range `A → B` gives the start date A and the due date B; `16/12/2026`-style columns are read day first |
| `labels` | Tags, Labels, Etiketten, Étiquettes, Etichette, Etiquetas | | one label per comma-separated value |
| `priority` | Priority, Priorität, Priorité, Priorità, Prioridad, Prioridade | | High, Urgent, Critical, P0, P1 → 1; Medium, P2 → 2; Low, P3 → 3 (and their translations) |
| `project` | Project, Projekt, Projet, Progetto, Proyecto, Projeto | | the task's project by name (a relation `Name (link)` gives the name) instead of the database's |
| `notes` | Notes, Description, Notizen, Beschreibung, Descrizione, Notas … | | added to the top of the description |

| Notion | Becomes |
| --- | --- |
| a database | a project named after it |
| a row | a task; its page's body (without the title and property lines) is the description, with checklists, links and image links as written |
| `Parent item` | the parent task, by the page id in its link or by name; a parent outside the database is dropped with a warning |
| `Sub-item` | nothing more (the mirror of `Parent item`) |
| the page id | the task's origin, `{kind: "import", provider: "notion", id}`; a row without a page has no origin |

Columns with no role are not imported and are named once in a file-level note.

### OmniFocus (`omnifocus-csv`)

OmniFocus exports the items its window shows as CSV (**File → Export → Comma Separated Values**, or **CSV UTF-16**, on a Mac; **Settings → Database → Export to CSV** on iPhone and iPad; see the [OmniFocus guide](switch/omnifocus.md)). Columns are found by name, so the OmniFocus 2 layout (`Context`), the OmniFocus 3 and 4 layout (`Tags`) and OmniFocus 4.7's `Planned Date` are all read. Dates in the file are UTC and become floating dates in the import's time zone. Verified against an OmniFocus 2 export and the OmniFocus 3 and 4.7 layouts.

| OmniFocus | Becomes |
| --- | --- |
| `Type` `Project` | a project; `Status` `done` or `dropped`: archived, with a warning; `inactive` (on hold): active, with a warning |
| `Type` `Action` (or `Inbox`) | a task |
| `Task ID` (`2`, `2.1`, `2.1.1`) | the place in the outline: the nearest project is the task's project, the nearest action its parent (action groups become tasks with subtasks); an action outside a project goes to the target project |
| `Name`, `Notes` | the title, the description (a project's notes become its notes) |
| `Tags` (comma-separated) and `Context` | labels |
| `Due Date` | the due date and time (no time when it is midnight) |
| `Planned Date` (4.7) | the due date and time; the `Due Date` becomes the deadline |
| `Start Date` (the defer date) | the start date |
| `Completion Date` | completed at that time |
| `Status` `dropped` on an action | completed, with a warning |
| `Duration` (`30m`, `1h30m`) | the estimate |
| `Flagged` `1` | priority 1 |
| the item's path of names | the task's origin, `{kind: "import", provider: "omnifocus", id: <digest>}`: Task IDs are positions, so a digest of the project and parent names identifies the item across exports |

OmniFocus's CSV has no repeat rules, folders, attachments or review data; the preview says so once.

### OmniFocus backup (`omnifocus-backup`)

OmniFocus's backup holds the whole database, so unlike the CSV it keeps folders, repeat rules and the order of actions. On a Mac choose **File → Export**, pick **Backup Document** and save it, or open one of the automatic backups (**File → Show Backups**). A backup is a folder, so compress it (right-click → **Compress**) and upload the ZIP; see the [OmniFocus guide](switch/omnifocus.md). The import replays its transactions in order, as OmniFocus does when it opens the file. Choosing `omnifocus-csv` for a backup (or the reverse) reads the file as what it is.

| OmniFocus | Becomes |
| --- | --- |
| a folder | a project; a folder inside a folder becomes its sub-project |
| a project | a project, inside its folder's project; done or dropped: archived, with a warning; on hold: active, with a warning |
| an action, an action group | a task in its project, its actions as subtasks; an Inbox action goes to the target project |
| the order of folders, projects and actions | kept |
| the context and every tag | labels, in the action's order |
| due, planned (4.7), defer, completed | as in the CSV: the due date and time (planned then due, the due date becoming the deadline), the start date, completed at that time |
| a dropped action | completed, with a warning |
| the repeat (`FREQ=…` rule) | the repeat; "Repeat from completion" (defer or due again) repeats after completion; a rule OpenTodo cannot express is left out with a warning naming it |
| estimated minutes, flag, note | the estimate, priority 1, the description |
| the OmniFocus id | the task's origin, `{kind: "import", provider: "omnifocus", id: <id>}`, so a newer backup of the same database skips what was imported |

Attachments, review intervals, perspectives and a project's sequential order are not imported; the preview says so once. A backup imported after a CSV of the same data creates the items again (the two files identify items differently), so pick one. An encrypted database is refused; the message suggests a Backup Document from **File → Export** or the CSV. The file is read in memory under the ZIP limits above, and its XML is refused with a document type declaration or more than 64 levels of nesting. Written from the community notes on the format and checked against hand-built backups, not yet a real one.

### Asana (`asana-csv`)

Asana exports one project as CSV from the project menu (**Export → CSV**). The project is named after the file (or its name in a ZIP); a ZIP of several project files imports them in one job.

| Asana | Becomes |
| --- | --- |
| `Section/Column` | a section, in the order they first appear; when every task has one, the project opens as a board |
| `Name`, `Notes` | the title and the description |
| `Parent task` | the parent task, matched by name in the same file (a warning when it is not there) |
| `Tags` | labels |
| `Due Date` (and `Due Time`), `Start Date` | the due date and time, the start date |
| `Completed At`, `Created At` | completed at that time, created at |
| `Priority` High / Medium / Low | p1 / p2 / p3 |
| `Assignee`, `Assignee Email` | kept when it is your own email address, otherwise dropped with a warning; `Collaborators` are dropped with a warning |
| `Blocked By (Dependencies)` | [Blocked by](tasks-and-projects.md#wait-for-another-task), when the task is in the same file |
| `Projects` | a note: one file is imported as one project |
| any other column | a [custom field](#custom-fields): numbers become a number field, Yes/No a checkbox, dates a date field, at most ten distinct values a choice, anything else text |
| `Task ID` | the task's origin, `{kind: "import", provider: "asana", id: <Task ID>}` |

### Microsoft To Do (`microsoft-todo-json`)

Microsoft To Do has no export. The [Microsoft To Do guide](switch/microsoft-todo.md) has a short PowerShell script that reads your lists through Microsoft Graph and writes one JSON file; the importer reads that file (an array of lists, each with its `tasks`, or Graph's `value` wrapper).

| Microsoft To Do | Becomes |
| --- | --- |
| list | a project (`Tasks`, the default list, goes to your Inbox or the target project; flagged emails go to a project "Flagged emails"); a shared list (`isShared`) becomes your own project, with a note in the preview |
| `title`, `body` | the title and the description (HTML becomes plain text: the head, styles, scripts and comments go, list items become `- ` lines) |
| `importance` high | p1 |
| `categories` | labels |
| `status` completed, `completedDateTime` | completed, at that time; `notStarted`, `inProgress`, `waitingOnOthers` and `deferred` are open tasks, any other status an open task with a warning |
| `checklistItems` | subtasks with their creation time; checked items are completed at `checkedDateTime` |
| `dueDateTime`, `startDateTime` | the due date and start date, without a time (To Do has none). Graph usually returns the day's local midnight converted to UTC (15 April at UTC+2 is `2023-04-14T22:00` UTC), so the value is converted into the import's time zone and rounded to the nearest midnight; a value at exactly midnight, in any zone, is the written day |
| `reminderDateTime` with `isReminderOn` | a reminder at that moment; Windows time zone names are converted, an unknown one drops the reminder with a warning |
| `recurrence` | a rule with the same dates: daily, weekly on days, monthly on a day or on the first to fourth or last weekday ("every 2nd thursday", "every last weekday"), yearly on a date or on the nth weekday of a month, each with its interval where the rule has one, and the range's end date (`until`) or count (`for N times`). Other patterns, such as two weekdays of the month, are dropped with a warning; a completed task keeps no rule |
| `linkedResources` | link attachments (a single link also becomes the origin's link); one without `webUrl` is dropped with a warning |
| file attachments (`hasAttachments`) | dropped with a warning: the guide's script does not download them |
| `id` | the task's origin, `{kind: "import", provider: "microsoft-todo", id: <id>}` |

### Apple Reminders (`apple-reminders-json`)

Apple Reminders has no export. Reminders syncs over [CalDAV](caldav.md) when your lists are in iCloud; otherwise the [Apple Reminders guide](switch/apple-reminders.md) shows a Shortcut that writes your reminders to one JSON file.

| Apple Reminders | Becomes |
| --- | --- |
| `list` | a project (`Reminders`, the default list, goes to your Inbox or the target project) |
| `title`, `notes` | the title and the description |
| `subtasks`, `parent` | subtasks |
| `priority` 1–4 / 5 / 6–9 / 0 | p1 / p2 / p3 / p4 |
| `flagged` | the label `flagged` |
| `tags` | labels |
| `url` | a link attachment |
| `dueDate` | the due date, with its time in the import's time zone when it has one |
| `isCompleted`, `completionDate`, `creationDate` | completed at that time, created at |
| `identifier` | the task's origin, `{kind: "import", provider: "apple-reminders", id: <identifier>}` |

### Any.do (`anydo-json`)

Any.do sends your data as JSON when you ask for it (see the [Any.do guide](switch/anydo.md)). The format is not documented and may change without notice.

| Any.do | Becomes |
| --- | --- |
| category | a project (the default category goes to your Inbox or the target project) |
| `title`, `note` | the title and the description |
| `parentGlobalTaskId` | the parent task |
| `priority` High | p1 |
| `status` CHECKED or DONE | completed; `DELETED` tasks are skipped and counted in a note |
| `dueDate` | the due date, with its time unless it is midnight |
| `repeatingMethod` daily, weekly, monthly, yearly | a recurrence rule |
| `tags` | labels |
| `alert` | a reminder at that moment |
| shared members, attachments, the daily plan | dropped with a warning |
| `globalTaskId` | the task's origin, `{kind: "import", provider: "anydo", id: <globalTaskId>}` |

### iCalendar (`ics`)

An iCalendar file (RFC 5545) holds tasks as `VTODO` components. Nextcloud Tasks saves a list as one with **Download** in the list's menu (Nextcloud Calendar's **Export** gives the same file); Thunderbird, Evolution and Tasks.org save the same format. Each task is read with the same mapping as a task sent over [CalDAV](caldav.md), so a list reads the same whether you import it or sync it.

| iCalendar | Becomes |
| --- | --- |
| `X-WR-CALNAME` | one project of that name for the whole file; without it the tasks go to your Inbox or the target project |
| `SUMMARY`, `DESCRIPTION` | the title and the description |
| `RELATED-TO;RELTYPE=PARENT` (or `RELATED-TO` without `RELTYPE`) | a subtask of the task with that `UID`, wherever that task is in the file; a parent that is not in the file makes it a top-level task, with a warning |
| `RELATED-TO;RELTYPE=DEPENDS-ON` | blocked by that task |
| `PRIORITY` 1–4 / 5 / 6–9 / 0 | p1 / p2 / p3 / p4 |
| `DUE` | the due date, with its time in the import's time zone when it has one |
| `DTSTART` and a different `DUE` | the due date (`DTSTART`) and the deadline (the date of `DUE`), as over CalDAV |
| `DTSTART` alone | the start date |
| `STATUS:COMPLETED` or `CANCELLED`, `COMPLETED` | completed at that time |
| `CREATED` | created at |
| `CATEGORIES` | labels |
| `RRULE` | a recurrence rule, when the [rule grammar](#recurrence) can express it; otherwise dropped with a warning |
| `ESTIMATED-DURATION` | the estimate |
| `VALARM` with `ACTION:DISPLAY` | a reminder: before or after the due time, or at a fixed time; email and sound alarms, repeating alarms and location alarms are dropped with a warning |
| `UID` | the task's origin, `{kind: "import", provider: "ics", id: <UID>}`; importing the same file again skips the tasks it already created |

Only tasks are imported: events (`VEVENT`) and journal entries are counted in a note. Changes to single occurrences of a repeating task (`RECURRENCE-ID`) and skipped occurrences (`EXDATE`) are dropped with a warning; the series itself is imported. `PERCENT-COMPLETE` below 100, `LOCATION`, `URL`, `CLASS` and other properties are not kept. A task that cannot be read, for example one without a `UID` or cut off before its `END:VTODO`, is one row in error with the reason; the rest of the file still imports.

### Super Productivity (`super-productivity-json`)

Super Productivity saves all its data as one JSON file from **Settings → Sync & Backup → Export data** (see the [Super Productivity guide](switch/super-productivity.md)). Backups from version 14 on hold the data under `data`; older ones at the top level. Verified against backups of Super Productivity 19.3.1.

| Super Productivity | Becomes |
| --- | --- |
| `project` entities | projects; `isArchived` (or `isDone`, with a warning) arrives archived |
| the `INBOX_PROJECT` project | none: its tasks go to the target project (the Inbox unless you choose one) |
| `note` entities of a project | the project's notes |
| `tag` entities | labels, except the built-in `TODAY` tag |
| `TODAY` in a task's `tagIds` (backups before 14), with no date | due on the import date, with a warning |
| tasks in `task`, `archiveYoung.task`, `archiveOld.task` (or `taskArchive`) | tasks; archived ones completed |
| `title`, `notes`, `parentId` | the title, the description, the parent task |
| `isDone`, `doneOn` | completed at `doneOn` (or `modified`) |
| `dueDay`; `dueWithTime` (or `plannedAt`) | the due date; the due date and time in the import's time zone |
| `remindAt`, `deadlineDay` | an absolute reminder, the deadline |
| `timeEstimate` (ms) | the estimate in minutes, rounded up |
| `timeSpentOnDay` (`{"YYYY-MM-DD": ms}`) | one time entry per day, from 09:00 on that day (in the import's time zone) for that day's minutes, capped at 24 hours with a warning |
| `repeatCfgId` → `taskRepeatCfg` (`repeatCycle`, `repeatEvery`, weekday flags, `repeatFromCompletionDate`) | `every N days`, `every monday, thursday` (weekdays every 2+ weeks: `every N weeks` with a warning), `every N months`, `every N years`, `after completion`; a paused repeat is dropped with a warning |
| `issueType` `GITHUB` with the provider's `repo` and `issueId` | the task's origin, the GitHub issue; other trackers keep the address when the backup has one, otherwise a warning |
| link `attachments` | link attachments |
| `id` | the task's origin, `{kind: "import", provider: "super-productivity", id}` |

Boards, metrics, simple counters, `timeTracking` work sessions, plugins and `globalConfig` (including any sync settings) are not imported.

### Tududi (`tududi-db`)

Tududi keeps its data in one SQLite file (`production.sqlite3`); upload a copy of it, or a ZIP holding it (see the [Tududi guide](switch/tududi.md)). Like a [Things database](#things-database-things-db) it is read on the server from a private temporary copy, read-only, with fixed queries over plain tables, and the copy is deleted after the preview or import. A database whose tables lack a column the mapping reads is refused with `400 unsupported_format`, naming the Tududi version the mapping was verified against (1.14). With several accounts in the file, the first account's data is imported and a note says so. Dates are read in the time zone of the Tududi account.

| Tududi | Becomes |
| --- | --- |
| area | a parent project |
| project (`area_id`) | a project inside its area's project; status `done` or `cancelled`: archived, with a warning |
| project `description` and the project's `notes` (title and Markdown) | the project's notes, the notes after the description |
| notes without a project | not imported; a note counts them |
| task `name`, `note` | the title, the description |
| `project_id`, `area_id`, neither | the project, the area's project, the target project (the Inbox unless you choose one) |
| `parent_task_id` | the parent task |
| `priority` 2 (high), 1 (medium), 0 (low), none | priority 1, 2, 3, 4 |
| `due_date` with `due_has_time` | the due date, with its time when it has one |
| `start_date`, `estimated_minutes`, `reminder_at` | the start date, the estimate, an absolute reminder |
| `status` 2 (done), 3 (archived), 5 (cancelled, with a warning) | completed at `completed_at` (or `updated_at`) |
| tags (`tasks_tags`) | labels; the built-in `someday` tag parks the task in Someday |
| on the latest Today plan (`daily_plan_items`), without a due date | due on the import date, with a warning |
| `recurrence_type` `daily`, `weekly` (`recurrence_weekdays`), `monthly` (`recurrence_month_day`), `monthly_weekday`, `monthly_last_day`, with `recurrence_interval`, `completion_based` and `recurrence_end_date` | `every N days`, `every monday, thursday` or `every N weeks` (weekdays every 2+ weeks: with a warning), `every 15th`, `every 2nd tuesday`, `every last day`, `after completion`, `until YYYY-MM-DD`; what the grammar cannot say is dropped with a warning |
| `comments` | appended to the description with their date |
| `inbox_items` with status `added` | tasks without a project |
| `uid` | the task's origin, `{kind: "import", provider: "tududi", id: <uid>}` |

Tags on projects are dropped with a warning; attachments (not in the database) and task relations are counted in a note; onboarding example tasks (`example_of`) are skipped.

### Vikunja (`vikunja-export`)

Vikunja (0.22 and later) exports all of an account's data as a ZIP from **Settings → Export your data** (see the [Vikunja guide](switch/vikunja.md)). Upload the ZIP as it is: `data.json` holds the projects and tasks, `files/` the attached files. A `data.json` uploaded alone imports everything except the files. Verified against exports of Vikunja 0.22.1 and 2.7.1.

| Vikunja | Becomes |
| --- | --- |
| project, `parent_project_id` | a project, a sub-project; `is_archived` projects arrive archived |
| the default project `Inbox` | none: its tasks go to the target project (the Inbox unless you choose one), with a note |
| the buckets of the project's first Kanban view (on the view from 0.23, on the project in 0.22) | sections of open tasks, and the project opens as a board; not the done bucket, and none when every open task is in one bucket |
| `title`, `description` (HTML) | the title, the description as Markdown text (paragraphs, lists, links, bold and italic) |
| `done`, `done_at` | completed at `done_at`, or at `updated` when Vikunja left `done_at` unset |
| `due_date`, `start_date` | the due date (with its time unless midnight) and the start date, in the import's time zone |
| `end_date` | dropped with a warning |
| `priority` 5 and 4, 3, 2, 1 and 0 | priority 1, 2, 3, 4 |
| `labels` | labels |
| `repeat_after` (seconds) with `repeat_mode` 0 | `every N days` when it is a whole number of days; other intervals are dropped with a warning |
| `repeat_mode` 1, 2 | `every month`; the interval `after completion` |
| `reminders` absolute, or `relative_to` `due_date` | absolute reminders, reminders relative to the due time |
| `reminders` relative to `start_date`, to `end_date` | an absolute reminder at the time Vikunja computed; dropped with a warning |
| `related_tasks` `parenttask`, `blocked` | the parent task, [Blocked by](#mapping-rules); other relation kinds are dropped with a warning |
| `attachments` with their file in `files/<file id>` | file attachments, stored under the attachment limits like an [own export's files](#own-export-opentodo) |
| `comments` | appended to the description with their date |
| `assignees` | dropped with a warning |
| `id` | the task's origin, `{kind: "import", provider: "vikunja", id}` |

Colours, `percent_done`, favourites, `filters.json`, backgrounds and the List, Gantt and Table views are not imported.

### CSV (`csv`)

UTF-8, with a header row. Comma, semicolon and tab separators are detected from the header; quote fields that contain the separator. Header names are case-insensitive and spaces or dashes count as underscores (`Due Date` is `due_date`). Only `title` is required.

| Column | Also accepted | Value |
| --- | --- | --- |
| `title` | `task`, `content`, `summary` | required |
| `description` | `notes`, `note` | text |
| `project` | `list`, `project_name` | project name; an existing project with the same name (ignoring case) is reused, otherwise one is created |
| `section` | | a section of the task's project (or a label, or ignored, by option); see [Sections](#sections) |
| `parent` | `parent_id` | the `id` of another row, or the title of exactly one row: the task becomes its subtask |
| `id` | `source_id` | your identifier for the row, used by `parent` and to recognise a repeated import |
| `priority` | | `1`–`4` or `p1`–`p4` (1 highest); also `high`, `medium`, `low`, `none`; blank = 4 |
| `due_date` | `due` | `YYYY-MM-DD`, `YYYY-MM-DDTHH:MM[:SS]` (floating) or with a `Z`/offset (converted to the chosen time zone) |
| `due_time` | | `HH:MM`; requires `due_date` |
| `labels` | `tags`, `label` | comma-separated label names; missing labels are created |
| `completed_at` | | a date, date-time or Unix time (milliseconds; seconds are recognised); `true`/`yes`/`x`/`1` means "completed now" |
| `completed` | `done` | `true`/`yes`/`x`/`1` marks the task completed at import time |
| `created_at` | `created` | like `completed_at`; defaults to the import time |
| `recurrence` | `repeat`, `repeats`, `recurring`, `rrule` | a recurrence rule, an RRULE or a common spelling; see [Recurrence](#recurrence) |
| `reminder` | `reminders` | one or more reminders separated by `;`, `,` or `\|`; see [Reminders](#reminders) |
| `start` | `start_date` | `someday` parks the task, a date `YYYY-MM-DD` defers it until that day; with a `due_date` too, Someday is dropped with a warning |
| `evening` | | `true`/`yes`/`x`/`1` marks the task for This Evening |
| `energy` | | `deep`, `medium`, `low` or `minimal`, any letter case; another value is dropped with a warning on that row |
| `deadline` | | the day the task must be finished by, `YYYY-MM-DD`; a date-time keeps its date (with a warning); anything else is a row error |
| `attachment` | `attachments`, `files`, `links` | one or more `http(s)` addresses separated by `;`, `,` or `\|`, each kept as a link attachment; anything else is dropped with a warning |
| `blocked_by` | `depends_on`, `waits_for` | the rows this task waits for, by `id` or by a unique title, separated by `;`, `,` or `\|`; a row that is not in the file, or one that would make tasks wait for each other, is dropped with a warning |

Columns named `comment(s)` or `assignee` are recognised as unsupported: a non-empty value is dropped with a warning on that row. Any other column is listed as ignored in the preview.

Rows are numbered like the file's lines (the header is row 1). A row with an invalid value is an `error` naming the row and the value, for example `row 35: invalid priority "urgent!" (expected 1-4 or p1-p4)`.

```csv
id,title,project,section,parent,priority,due_date,due_time,labels,recurrence,reminder
1,Write report,Work,Q4,,p1,2026-10-20,14:30,"focus, deep",,30m before
2,Collect numbers,Work,Q4,1,2,2026-10-18,,,,
3,Water plants,,,,,,,home,every week,
4,Standup,Work,Daily,,,2026-10-13,09:30,,every weekday,15
```

### `json-generic`

A top-level array of task objects, or an object with a `tasks` array and an optional `projects` array (`{id, name, parent_id, description}`; `parent_id` makes sub-projects, and `description`, `notes` or `note` becomes the project's note when the project is created; an existing project with that name keeps its own note). Key names are matched leniently:

| Task attribute | Keys read |
| --- | --- |
| title | `title`, `name`, `content`, `summary`, `text` |
| description | `description`, `notes`, `note`, `body` |
| project | `project_id` (an id from `projects`), or `project` / `project_name` / `list` (a name) |
| section | `section`, `section_name`, `column`, `heading` |
| parent | `parent_id`, `parent`, or nesting under `subtasks` / `children` |
| priority | `priority`: 1–4, `p1`–`p4`, `high`/`medium`/`low`/`none` |
| due | `due`, `due_date`, `dueDate`: a string, or `{date, time?}` / `{datetime}` |
| deadline | `deadline`: a date string; a date-time keeps its date (with a warning) |
| labels | `labels`, `tags`: strings, `{name}` objects or a comma-separated string |
| completion | `completed`, `done`, `checked` (booleans), `status: "completed"`, and `completed_at` / `completedAt` for the time |
| created | `created_at`, `createdAt`, `created` |
| recurrence | `recurrence`, `rrule`, `repeat`, `recurring`, `recurrence_rule`, `recurrenceRule`, `repeatRule`, or a `due` object with `is_recurring` and its `string`; a string, an array of RRULE strings or a `{frequency, interval, days}` object |
| reminders | `reminders`, `reminder`, `alarms`, `reminder_at`, `remind_at`, `reminderDateTime`: one value or an array |
| attachments | `attachments`, `files`, `attachment`: strings or `{name, url}` objects; `http(s)` addresses become link attachments, anything else is dropped with a warning |

### `json-items`

An object with `projects`, `sections`, `items` and optionally `labels`, `notes` and `reminders` arrays joined by ids.

| Source | Becomes |
| --- | --- |
| `projects[].name`, `parent_id` | project and sub-project; the source inbox (`inbox_project: true`) maps to the target project |
| `projects[].description` (or `notes`, `note`) | the project's note, for created projects only |
| `items[].content`, `description` | title, description |
| `items[].project_id`, `section_id` | project, section |
| `sections[]` | sections of their project, created even when empty, in file order (with `sections: section`; deleted ones are skipped) |
| `items[].parent_id` | subtask |
| `items[].priority` | counted upwards in the source: 4 → 1, 3 → 2, 2 → 3, 1 → 4 |
| `items[].due.date` | due date (date-times with a zone are converted) |
| `items[].due.is_recurring`, `due.string` | recurrence rule from the due string (`every tue 4pm` → `every tuesday`, `every! 2 weeks` → `every 2 weeks after completion`); a string that cannot be expressed is a warning |
| `reminders[]` (`item_id`) | `type: "relative"` with `minute_offset` → reminder that many minutes before the due time; `type: "absolute"` with `due.date` → reminder at that time; `location` reminders and `is_deleted` ones are dropped (location with a warning) |
| `items[].labels` | label names |
| `items[].checked`, `completed_at`, `added_at` | completion, completion time, creation time |
| `deadline` (`{date}`) | the task's deadline |
| `notes[]`, `duration` | dropped with a warning on the item |

Items and projects marked `is_deleted` are skipped.

### `json-lists`

`{"lists": [{"id", "title", "tasks": [...]}]}`; each list becomes a project with its title. Tasks read `title`, `notes` (description), `due` (RFC 3339; converted to the chosen time zone), `status: "completed"` and `completed` (completion time), `parent` (a task id) or nested `subtasks`, and `starred` / `important` (priority 1). `recurrence` (string, RRULE array or `{pattern: {type, interval, daysOfWeek}}`) becomes a rule and `reminderDateTime` (or the other reminder keys of `json-generic`) a reminder. `links` are dropped with a warning; tasks marked `deleted` are skipped.

### Notes from other apps (`markdown-notes`, `enex`)

These two formats bring [notes](notes.md), not tasks. Each file or Evernote note becomes a standalone note, personal unless you choose a target project.

- **Markdown** (`markdown-notes`): upload a ZIP of the folder, or one `.md` file. The title comes from the front matter's `title`, else a first line `# Heading`, else the file name (a Bear TextBundle's folder name). Front matter `tags` and inline `#tags` (`#home`, `#home/kitchen`; not `#12`, not inside code) become labels, at most 10 a note; `created` or `date` becomes the creation time. Wiki links `[[Note]]`, `[[Note#Heading]]` and `[[Note|text]]` to another note of the same upload become links to it; a link to a note that is not in the upload keeps its text. Images and other files are counted in the preview, not imported; settings folders such as `.obsidian/` are skipped.
- **Evernote** (`enex`): export a notebook as `.enex`. Headings, paragraphs, bold, italic, strikethrough, links, lists, checklists, quotes, code blocks, rules and simple tables become Markdown; tags become labels; the source URL of a clipped page becomes a link at the end. Attached files are counted, not imported; encrypted text is left out with a warning on its row.

Apple Notes has no export of its own: export with an app that writes Markdown (or `.enex`) and import that. A note already imported from the same file is skipped the next time, and undo removes the notes.

## Mapping rules

- **Projects** are matched by name, ignoring case, against existing non-deleted projects; otherwise created. Tasks without a project go to the target project (option) or the Inbox.
- **Sections**: see [Sections](#sections).
- **Recurrence** and **reminders**: see [Recurrence](#recurrence) and [Reminders](#reminders).
- **Subtasks** are resolved after the whole file is read, so row order does not matter. A subtask joins its parent's project. A parent that is missing, invalid or would form a cycle leaves the task at the top level with a warning.
- **Labels** are matched by name, ignoring case; missing ones are created.
- **Dates**: plain dates stay dates; date-times without a zone keep their wall clock; date-times with a zone become the wall clock of that instant in the chosen time zone (default: the browser's zone in the web app, UTC through the API). Due dates are always stored floating. A deadline is a date only: a time on it is dropped with a warning, keeping the day as written. The preview counts the tasks that get a deadline.
- **Completion**: a completed row keeps its source completion time, or the import time when the source has none.
- **Unsupported attributes** (attachments that are not web addresses, comments, assignees, links, location reminders, recurrence rules the grammar cannot express) never block a row: the task is imported and the row carries a warning naming what was dropped.
- **Custom fields**: see [Custom fields](#custom-fields).

### Custom fields

Trello custom fields, Asana's extra columns and Linear estimates become [custom fields](custom-fields.md) of the task's project. A field of the same name (ignoring case) and type in that project is reused; otherwise one is created, and the preview counts it under new fields. A choice field gets the values in the order they first appear. A value is dropped with a warning when the project already has a field of that name with another type, when the project already holds 30 fields, or when the task goes to the Inbox (fields belong to a project). Undo removes the fields the import created and leaves fields that were there before.

### Sections

With `sections: section` (the default) a row's section becomes a real section of the task's project: an existing live section with the same name (ignoring case) is reused, otherwise one is created once per project, after the existing ones. A subtask's section is looked up in the project it ends up in. Tasks without a project (the Inbox, when no target project is chosen) cannot hold sections, so their section becomes a label, with a warning. `sections: label` turns every section into a label named like it (the behaviour before sections existed), `sections: ignore` drops them. Re-importing a file finds the sections it created by name (and, for `json-items`, by source id), so nothing is duplicated.

### Recurrence

A recurrence becomes a rule of the [recurrence grammar](recurrence.md), stored in canonical form, when the grammar can express it. Accepted, in this order:

1. The grammar itself: `every day`, `every 2 weeks`, `every monday, friday`, `every 15th`, `every last friday`, `every 3 days after completion`, `… until 2027-01-01`, `… for 10 times`.
2. An iCalendar RRULE, with or without the `RRULE:` prefix (`FREQ=WEEKLY;INTERVAL=2`, `FREQ=MONTHLY;BYDAY=-1FR`), when it maps exactly onto a rule (as for [CalDAV](caldav.md)).
3. Common spellings: `daily`, `weekly`, `monthly`, `yearly`, `annually`, `biweekly`, `fortnightly`, `every other day|week|month|year`, `every other <weekday>` (→ `every 2 weeks on <weekday>`, or `every 2 weeks` when the task is due on that weekday), `weekdays`, `every workday`, `every first workday` … `every last workday` (`every 1st weekday` … `every last weekday`), `every weekend`, `each …` and `ev …` for `every …`, and `every! …` for "after completion" (`every! 3 days` → `every 3 days after completion`). A trailing time of day (`every tue 4pm`, `every day at 09:00`) is removed: the due time carries it.
4. A structured object `{frequency|freq|type|unit, interval, days|daysOfWeek|byday}` (also under `pattern`), e.g. `{"frequency": "weekly", "days": ["MO", "TH"]}` → `every monday, thursday`, and an array of RRULE strings.

Anything else (hourly rules, `starting …`, an interval combined with weekdays in a structured object, free text) is shown in the preview as a warning on the row, `recurrence "every 3 hours" not supported; imported without a rule`, and the task is imported without a rule. A recurring task without a due date gets the rule's first date from today in the chosen time zone, as in the app. Imported recurring tasks are series of their own (no `series_id`).

### Reminders

Reminders are created together with their task (a task that is skipped, for example as already imported, brings none) and belong to you, like every reminder.

| Value | Becomes |
| --- | --- |
| a number, or a string of digits | relative reminder that many minutes before the due time |
| `30m`, `1h`, `2 days`, `15 min before` | relative reminder before the due time |
| an ISO 8601 duration (`-PT15M`, `-P1D`) | relative reminder; a negative duration is before the due time |
| a date-time (`2026-10-20T08:00`, with or without zone) or a date | absolute reminder at that time (floating values in the chosen time zone, a date at 09:00) |
| an object with `offset_minutes` (negative = before), `minute_offset` / `minutes_before` (minutes before) or `offset` / `trigger` (a duration) | relative reminder |
| an object with `datetime`, `at`, `remind_at`, `fire_at`, `time`, `date` or `due.date` | absolute reminder |
| `type: "location"` | dropped with a warning |

A relative reminder fires at the due time plus its offset, with a date-only due counting as 09:00, in the chosen time zone. On a task without a due date it is kept but does not fire (the row says so). A reminder whose time has already passed at import time is imported dismissed, with a warning, so no stale notification is sent. Offsets beyond one year are dropped with a warning.

With a [default reminder](default-reminders.md) set, a dated task from another app also gets it, by the same rule as a task you give a date in the app: not when the file gave it a reminder before its due time, nor when it is completed or a habit. One whose time has already passed is added dismissed, so an import sends no burst of notifications; it rings again once the task gets a new date. An OpenTodo export keeps only its own reminders.

To give the default reminder to tasks you imported before you set it, or before OpenTodo did this, choose **Add reminders** beside that import under **Past imports**. Only its open, dated tasks that never had a reminder get one; a task whose reminder you deleted stays without. Running it again adds nothing, and **Undo** on the import removes them with its tasks.

### Origins

Tasks from Todoist, TickTick, Things, Linear, Google Tasks, Trello, Asana, Microsoft To Do, Apple Reminders, Any.do and iCalendar files keep where they came from as their [origin](capture.md#where-a-task-came-from), written in the import's operations like every other field. The task panel, its history and the command palette read it as **Imported from Todoist** (or the app it came from, **Imported from iCalendar** for an `.ics` file), and `ot list` as `Todoist`; the source id is the importer's key for duplicates and is never shown. In the task panel it is a quiet line at the bottom, not beside the project. A row shows no origin for an import, except a Trello card's link as its icon. To drop it from many tasks, tick them and choose **Remove origin**. Tasks from a generic CSV or JSON file get none, and the preview has no origin column. Duplicate detection still uses the importer's own memory (below), not the origin.

## Duplicates

Checked in this order:

1. Own export: an id that already exists is `skip` (`exists`) or, with `existing: overwrite`, `update`.
2. A source row recorded by an earlier, not undone import of the same format for this account is `skip` (`already_imported`). Importing the same file twice therefore creates nothing the second time. CSV rows without an `id` column are recognised by their content.
3. A row whose title (trimmed, ignoring case), project and due date match an existing open task is `skip` (`possible_duplicate`), unless the `duplicates` option is `import`, in which case it is created with a warning.

## Options

| Option | Values | Default |
| --- | --- | --- |
| `format` | a format id from the table above | detected |
| `targetProject` | id of one of your projects | Inbox |
| `timeZone` | IANA zone, e.g. `Europe/Rome` | `UTC` (the web app sends the browser zone) |
| `sections` | `section`, `label`, `ignore` | `section` |
| `duplicates` | `skip`, `import` | `skip` |
| `errors` | `skip_rows`, `abort` | `skip_rows` |
| `existing` | `skip`, `overwrite` (own export only) | `skip` |
| `workspace` | id of one of your workspaces | the default workspace; for an own export, the export's own workspaces |
| `columns` | for `notion-csv`: `{role: column or null}`, roles `status`, `due`, `labels`, `priority`, `project`, `notes` | the preview's guesses |

With `skip_rows`, bad rows are reported and everything else is imported; a bad row never leaves a partial task. With `abort`, any row in error fails the job before anything is written and names the first bad row.

### Workspace

`workspace` puts the import into one of your [workspaces](workspaces.md): every project, label and saved view it creates, and every task it creates without a project, goes there (tasks in a project follow their project). An existing project or label is reused by name only when it is in that workspace, and a task without a project is a possible duplicate only of an open task in that workspace's Inbox. The Import screen offers the choice when you have more than one workspace, and starts with the workspace you have open; `ot import --workspace Work` does the same from the terminal.

For an OpenTodo export the default is **As in the export**: the export's workspaces are matched to yours by id, then by name; one that matches nothing is created when it was the exporter's own and you have room under the workspace limit, and otherwise its items go to your default workspace with a note. Members and groups are never imported. Choose a workspace instead to put everything into it; then no workspace is created and the preview says "Everything goes into Work".

An id that is not one of your workspaces (it does not exist, or you are not a member) answers `400 invalid_input` with the same message either way, and a `targetProject` outside the chosen workspace is refused the same way. Any member of a workspace can import into it. Undo removes the job's items wherever they are.

## Jobs, limits and undo

- One import job per account runs at a time; starting a second one answers `409 conflict` naming the running job.
- Files may be at most `OPENTODO_IMPORT_MAX_MB` megabytes (default 20, allowed 1–200) and 50,000 rows; larger files answer `413 too_large`.
- In a CSV file one field may hold at most 1 MiB, one record 4 MiB and 1,000 fields; a JSON file may be nested at most 256 levels deep. A file over one of these answers `413 too_large` with a message naming the limit (and, for CSV, the line), and nothing is imported. Exports from the apps listed here stay far below them.
- Ops are written in batches of at most 1,000 and progress is saved after each batch. If the server restarts mid-import, the job shows `failed` with the counts of what was written, and undo removes it.
- **Undo** tombstones every project, task, label, section, reminder and saved view the job created, through the op log: they disappear from every view and from other devices after their next sync, and stay in the export with `deleted_at`. Entities the job only updated are left alone. As when deleting in the app, open tasks you later added to an undone project move to the Inbox, open tasks you later put into an undone section move to "No section", and undone labels are removed from your other tasks. Undo is idempotent. After an undo the same file can be imported again.
- **Webhooks** see an import as one `import.completed` delivery per finished job and one `import.undone` per undo, not one event per task. See [Webhooks → Imports](webhooks.md#imports).

Job records (status, options, counts, row errors) are operational metadata kept in the server database; they are not part of the export.

### Memory

The preview reads the whole file once. CSV is streamed record by record; a JSON file is decoded in one piece and takes roughly five times its size in memory, so the largest default file (20 MB of JSON) peaks around 100–120 MB during the preview and the start of the job, released afterwards. Typical imports of a few thousand rows stay under 10 MB. On a 1 GB Raspberry Pi keep the default or lower `OPENTODO_IMPORT_MAX_MB`.

## API

All routes require a session or a bearer token, like the rest of the API. Uploads are `multipart/form-data` with a `file` part and the options either as one JSON `options` part or as individual fields named like the options.

```bash
# Preview (nothing is written)
curl -sS "$OT/api/v1/import/preview" -H "Authorization: Bearer $TOKEN" \
  -F file=@tasks.csv -F timeZone=Europe/Rome -F workspace=<workspace-id>

# Start the job → 202 {"job": {"id": "…", "status": "running", …}}
curl -sS "$OT/api/v1/import" -H "Authorization: Bearer $TOKEN" \
  -F file=@opentodo-export.json -F 'options={"existing":"overwrite"}'

# Follow it, list jobs, undo
curl -sS "$OT/api/v1/import/jobs/<id>" -H "Authorization: Bearer $TOKEN"
curl -sS "$OT/api/v1/import/jobs" -H "Authorization: Bearer $TOKEN"
curl -sS -X POST "$OT/api/v1/import/jobs/<id>/undo" -H "Authorization: Bearer $TOKEN"
```

See [docs/api.md](api.md#import) for the response shapes and error codes.
