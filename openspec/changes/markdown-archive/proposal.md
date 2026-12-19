# Proposal

## Why

"Can I trust this for years?" is the first question people ask a self-hosted app, and OpenTodo's answers so far need OpenTodo to read them: a backup is a database archive, the JSON export is for programs, and the CSV files are spreadsheets of rows. The one format that is readable by anyone, anywhere, in fifty years is plain text. Markdown is plain text that every notes app, editor and website already reads.

The owner chose it in the roadmap review (2026-12-12): "an archive readable in 50 years, if possible only Markdown".

## What Changes

- **A Markdown archive**: a folder of plain Markdown files that holds everything a person keeps in OpenTodo, written next to their scheduled backups (a folder, S3 or WebDAV) and downloadable at any time from **Settings → Data**.
- **The layout**, readable without any explanation, with a `README.md` that explains it anyway:
  - `Projects/<project>.md`, sub-projects as folders, sections as headings and tasks as the same Markdown lines as `ot vault` (`- [ ] Pay rent 📅 2026-11-01 🔁 every month #bills`), so the archive opens in Obsidian like a vault.
  - `Inbox.md`.
  - `Notes/<note>.md` as written, with links kept, and their attachments beside them.
  - `Habits/<habit>.md`: the habit's rule, then one line per day ("2026-12-12 · done", "2026-12-12 · 12 min").
  - `Completed/<yyyy-mm>.md`: what was completed each month.
- **One way.** OpenTodo writes the archive and never reads it back; the two-way folder is `ot vault`. The archive goes back in through Import (Markdown folders, already supported for notes; `ot vault init --adopt` for projects).
- **End-to-end encrypted accounts:** the server cannot read their content, so the scheduled archive is not written for them; the device builds and downloads it from Settings → Data, as the readable export does.

Out of scope: reading changes back from the files, comments and history, attachments of tasks beyond links, and any change to backups' own format. Not **BREAKING**. Advances ROADMAP.md short range: "Trust you can check".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `readable-export`: a Markdown archive, scheduled next to backups and downloadable from the device.

## Impact

- Server: the backup scheduler writes the archive folder to the backup destination after each backup, for accounts without end-to-end encryption. No new environment variable: it follows the backup schedule and an owner switch in Settings → Data.
- Web: Settings → Data gains **Download Markdown archive**, built on the device from the local copy (also for encrypted accounts).
- Shared: the task line writer of `ot vault` (Go) becomes the one used by the archive; vectors in the vault guide cover both.
- Data model: no new field.
