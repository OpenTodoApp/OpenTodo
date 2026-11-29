# readable-export Specification

## Purpose
Lets a person take a copy of their tasks and notes that people and spreadsheets can read, built on their own device from its local data, also when the account encrypts its content end to end.

## Requirements

### Requirement: Readable JSON built on the device
On an unlocked device of an account with end-to-end encryption, Settings → Data SHALL offer a readable JSON file. The device SHALL read the export document the server already serves (`GET /api/v1/export`, unchanged) and replace every content value (custom field values, pending appends and object-valued content included), whatever form the server serves it in, ciphertext or plaintext, with the value the device holds for that entity and field in its local data, which it decrypted and checked when the value arrived: the server's copy of a content value SHALL never reach the file. A value the device holds only as undecryptable, or for an entity it does not hold, SHALL be left out of the file and counted, and so SHALL any ciphertext still left anywhere in the document (a routine's literals, for one); the count SHALL be shown after a saved download. Rows the device holds that the export lacks SHALL be counted, and the person told to sync first. The file SHALL keep the own-format shape (`"format":"opentodo-export"`, `"version":1`, the same collections and fields), with `encryption` set to null, so the importer reads it like any export. Values that are not content (dates, ids, numbers, structure) SHALL stay as the server serves them. The download needs the connection the export needs; offline the action is disabled. Building the file writes no operation, so offline behaviour and convergence are unaffected.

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
- **WHEN** a routine's steps hold a ciphertext literal the device holds no field for
- **THEN** the literal is removed from the file and counted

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
Settings → Data SHALL offer, for every account, a tasks CSV and a notes CSV built on the device the same way. Each file SHALL be UTF-8 with a byte order mark, lines ending in CRLF, a header row, and each field quoted when it holds a comma, a quote, a carriage return or a line feed, a quote inside doubled. A cell that starts with `=`, `+`, `@`, a tab or a carriage return, after any number of `'`, SHALL get one more `'` in front, so spreadsheet apps do not run it as a formula; a leading `-` SHALL stay. The tasks file SHALL have the columns `id`, `title`, `description`, `project`, `section`, `parent`, `priority`, `due_date`, `due_time`, `labels`, `completed_at`, `created_at`, `recurrence`, `reminder`, `deadline` and `start` (names where the export holds ids, label names joined with ", " and a name holding a comma or quote quoted inside the cell, times in ISO 8601 UTC, pending reminders as minutes before or an instant), so the CSV importer reads it again. A task without a title SHALL be left out and counted. The notes file SHALL have `id`, `title`, `project`, `labels`, `created_at` and `description`. Rows in the Trash SHALL be left out. On an account without encryption the files carry what the server serves; on an encrypted account the content comes from the device as for the readable JSON.

#### Scenario: Quoting
- **WHEN** a task is titled `Buy "milk", eggs` and its note has two lines
- **THEN** the title field is written `"Buy ""milk"", eggs"`, the note field is quoted with its line break kept, and every row ends in CRLF

#### Scenario: A formula-looking title
- **WHEN** a task is titled `=1+1 is two`, and another note line starts with `- `
- **THEN** the title cell is `'=1+1 is two` and the list line is written as it is

#### Scenario: Opens in a spreadsheet
- **WHEN** the tasks file is opened in a spreadsheet app
- **THEN** it starts with the UTF-8 byte order mark, so accented and non-Latin text reads correctly

#### Scenario: Imports again
- **WHEN** the tasks file is imported as CSV
- **THEN** every task arrives with its title (`=1+1 is two` without the added `'`), project, section, labels (`Errands, town` as one label), priority, due date, completion, recurrence, reminders, deadline and start

### Requirement: Warning before an unencrypted file
On an account with end-to-end encryption, every readable download (JSON or CSV) SHALL first show one line saying the file is not encrypted, and SHALL download only when the person confirms. Cancelling SHALL download nothing.

#### Scenario: Confirm
- **WHEN** a person on an encrypted account chooses Tasks (CSV)
- **THEN** a dialog says "This file is not encrypted. Anyone who has it can read your tasks and notes.", and the file downloads only after Download is chosen
