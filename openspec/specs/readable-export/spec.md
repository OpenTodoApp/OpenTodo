# readable-export Specification

## Purpose
Lets a person take a copy of their tasks and notes that people and spreadsheets can read, built on their own device from its local data, also when the account encrypts its content end to end.

## Requirements

### Requirement: Readable JSON built on the device
On an unlocked device of an account with end-to-end encryption, Settings → Data SHALL offer a readable JSON file. The device SHALL read the export document the server already serves (`GET /api/v1/export`, unchanged) and replace every content value (custom field values, pending appends and object-valued content included), whatever form the server serves it in, ciphertext or plaintext, with the value the device holds for that entity and field in its local data, which it decrypted and checked when the value arrived: the server's copy of a content value SHALL never reach the file. A routine's `steps`, `actions` and `condition`, whose text literals are not content fields, SHALL likewise come from the device's row when the device holds the routine. A value the device holds only as undecryptable SHALL always be left out and counted, whatever the server serves for it; a value of an entity the device does not hold SHALL be left out and counted unless the server's value carries no text; and any ciphertext still left anywhere in the document SHALL be removed and counted (a routine step then has an empty literal). The count SHALL be shown after a saved download. Rows that wait to upload from this device and are not in the export SHALL be counted, and the person told to sync first; rows the export never includes and nothing waits to upload for (a shared project the person left) SHALL NOT be counted. Workspace and theme names are not encrypted and SHALL come from the server like other plaintext. The file SHALL keep the own-format shape (`"format":"opentodo-export"`, `"version":1`, the same collections and fields), with `encryption` set to null, so the importer reads it like any export. Values that are not content (dates, ids, numbers, structure) SHALL stay as the server serves them. The download needs the connection the export needs; offline the action is disabled. Building the file writes no operation, so offline behaviour and convergence are unaffected.

#### Scenario: Titles and notes in plaintext
- **WHEN** an unlocked device of an encrypted account downloads the readable JSON of an account with the task "Dentist" and its note "Bring the X-rays"
- **THEN** the file carries `"title":"Dentist"` and the note text in `description`, `encryption` is null, and no value in the file is an `enc:` envelope

#### Scenario: A value the device can't decrypt
- **WHEN** one task's title arrived on the device as undecryptable
- **THEN** that task is in the file without `title`, and the page says 1 value could not be read on this device

#### Scenario: Plaintext the server made up
- **WHEN** the server's export holds the plaintext title "Forged by server" for a task this device holds as "Real title"
- **THEN** the file carries "Real title"

#### Scenario: A routine literal
- **WHEN** the server serves a routine whose steps hold the plaintext literal "Server text" and the device holds the routine with "Tidy up"
- **THEN** the file carries "Tidy up"

#### Scenario: Ciphertext the device does not explain
- **WHEN** a routine the device does not hold has a ciphertext literal in its steps
- **THEN** the literal is removed, the step stays with an empty literal, and it is counted

#### Scenario: Undecryptable behind an empty value
- **WHEN** the device holds a task's note only as undecryptable and the server serves an empty note
- **THEN** the note is left out and counted

#### Scenario: Not synced yet
- **WHEN** the device holds a task the server's export does not have yet
- **THEN** the page says 1 item is not on the server yet and asks to sync first

#### Scenario: The importer reads it
- **WHEN** the readable JSON is imported into an account without encryption
- **THEN** the preview detects the format `opentodo`, and the projects, tasks and notes arrive with their plaintext titles and notes

#### Scenario: Locked or offline device
- **WHEN** the device is locked, or offline
- **THEN** the readable JSON action is disabled and nothing is requested

### Requirement: Spreadsheet files of tasks and notes
Settings → Data SHALL offer, for every account, a tasks CSV and a notes CSV built on the device the same way. Each file SHALL be UTF-8 with a byte order mark, lines ending in CRLF, a header row, and each field quoted when it holds a comma, a quote, a carriage return or a line feed, a quote inside doubled. A cell that starts with `=`, `+`, `@`, a tab or a carriage return, or with `-` not followed by a space, a tab or a digit, after any number of `'`, SHALL get one more `'` in front, so spreadsheet apps do not run it as a formula; a Markdown list item (`- item`) and a negative number (`-30`) SHALL stay as they are. The tasks file SHALL have the columns `id`, `title`, `description`, `project`, `section`, `parent`, `priority`, `due_date`, `due_time`, `labels`, `completed_at`, `created_at`, `recurrence`, `reminder`, `deadline`, `start`, `workspace` and `workspace_id` (names where the export holds ids, label names joined with ", " and a name holding a comma or quote quoted inside the cell, times in ISO 8601 UTC, pending reminders as minutes before or an instant), so the CSV importer reads it again. A task's workspace SHALL be the one the app places it in: its project's (a sub-project's root project's) when it has one, else its parent task's, else its own; none, or a workspace the account is no longer in, SHALL be the default workspace. A task without a title SHALL be left out and counted. The notes file SHALL have `id`, `title`, `project`, `labels`, `created_at` and `description`. Rows in the Trash SHALL be left out. On an account without encryption the files carry what the server serves; on an encrypted account the content comes from the device as for the readable JSON.

#### Scenario: Quoting
- **WHEN** a task is titled `Buy "milk", eggs` and its note has two lines
- **THEN** the title field is written `"Buy ""milk"", eggs"`, the note field is quoted with its line break kept, and every row ends in CRLF

#### Scenario: A formula-looking title
- **WHEN** a task is titled `=1+1 is two`, another `-A1*2`, and a note starts with `- gloves`
- **THEN** the title cells are `'=1+1 is two` and `'-A1*2`, and the note is written as it is

#### Scenario: Opens in a spreadsheet
- **WHEN** the tasks file is opened in a spreadsheet app
- **THEN** it starts with the UTF-8 byte order mark, so accented and non-Latin text reads correctly

#### Scenario: Imports again
- **WHEN** the tasks file is imported as CSV
- **THEN** every task arrives with its title (`=1+1 is two` without the added `'`), project, section, labels (`Errands, town` as one label), priority, due date, completion, recurrence, reminders, deadline and start

#### Scenario: The workspace of each task
- **WHEN** an account has the workspaces Home (its default) and Work, a task in a sub-project of a Work project, its subtask, and an Inbox task with no workspace
- **THEN** the first two rows end with `Work` and Work's id, and the Inbox task's with `Home` and Home's id

### Requirement: Warning before an unencrypted file
On an account with end-to-end encryption, every readable download (JSON or CSV) SHALL first show one line saying the file is not encrypted, and SHALL download only when the person confirms. Cancelling SHALL download nothing.

#### Scenario: Confirm
- **WHEN** a person on an encrypted account chooses Tasks (CSV)
- **THEN** a dialog says "This file is not encrypted. Anyone who has it can read your tasks and notes.", and the file downloads only after Download is chosen
