## Why

People moving from OmniFocus can only bring a CSV export today (issue #3728). The CSV leaves out repeat rules, folders and the order of actions, and it only holds what the window showed when it was exported. OmniFocus's own backup (File → Export → Backup Document, or one of the automatic backups) holds the whole database, with all three. Reading it makes the move from OmniFocus complete in one step.

## What Changes

- A new named import format, `omnifocus-backup`: a `.ofocus-backup` (or `.ofocus`) package compressed to a ZIP, a ZIP holding one of its transaction ZIPs, or a bare `contents.xml`.
- The transactions are replayed in name order (master, then dated transactions; `add`, `update`, `delete`), so the import sees the database as OmniFocus last saved it.
- Folders become parent projects, projects keep their folder, actions and action groups keep their order, repeat rules become recurrence rules (fixed, or after completion), tags (several per action, in their order) become labels, and dates, estimates, flags and notes carry over as in the CSV.
- Choosing `omnifocus-csv` for a backup (as the "Switching from OmniFocus" picker does), or `omnifocus-backup` for a CSV, reads the file in the format it is.
- The file is untrusted: the archive, each inner archive and the XML are read in memory under limits (entries, unpacked size, nesting depth, no DTD or entities), and an encrypted database is refused with a message that says how to make a readable backup.

Out of scope: encrypted databases (OmniFocus's sync encryption), attachments, review intervals, perspectives, notifications, sequential order as dependencies, "complete with last action", and the OmniFocus web or Omni Automation APIs. No new environment variable, no change to the op log.

ROADMAP: advances "Switch from another app" (migration). No ROADMAP.md change.
