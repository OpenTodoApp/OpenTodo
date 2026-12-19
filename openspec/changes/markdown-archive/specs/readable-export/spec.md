## ADDED Requirements

### Requirement: Markdown archive
A person SHALL be able to keep a Markdown archive of their account: a folder of plain Markdown files with a `README.md` that explains its layout, `Inbox.md`, one file per project under `Projects/` (sub-projects as folders, sections as headings, tasks as the task lines of the Markdown vault), one file per note under `Notes/` with its attachments, one file per habit under `Habits/` holding its rule and one line per logged day, and one file per month under `Completed/`. The server SHALL write it to the backup destination after each scheduled backup when the owner has turned it on, for every account without end-to-end encryption, replacing the previous archive. Settings → Data SHALL offer to download it as a zip built on the device from its local copy, also for an end-to-end encrypted account, offline included. OpenTodo SHALL never read the archive back; its files SHALL import again through Import.

#### Scenario: A scheduled archive
- **WHEN** the owner turned on the Markdown archive, backups go to a WebDAV folder every night, and an account holds the project Home with the task "Pay rent" due 2026-11-01 repeating every month
- **THEN** after the next backup the WebDAV folder holds `Projects/Home.md` with the line `- [ ] Pay rent 📅 2026-11-01 🔁 every month`

#### Scenario: A habit's days
- **WHEN** the habit "Meditate" counts minutes and was logged 12 minutes on 2026-12-12
- **THEN** `Habits/Meditate.md` has the line `2026-12-12 · 12 min`

#### Scenario: Encrypted account
- **WHEN** an account uses end-to-end encryption
- **THEN** the server writes no archive for it, and Download Markdown archive on the user's device builds one with the decrypted content

#### Scenario: Offline download
- **WHEN** the device is offline and the user chooses Download Markdown archive
- **THEN** the zip is built from the device's copy and names the time of its last sync in `README.md`

#### Scenario: Edits to the files
- **WHEN** someone edits `Projects/Home.md` in the archive folder
- **THEN** nothing changes in OpenTodo, and the next archive replaces the file
