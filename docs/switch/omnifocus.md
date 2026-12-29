---
title: Switch from OmniFocus
summary: Bring your OmniFocus folders, projects, actions, tags, dates, repeats, estimates and flags to OpenTodo from an OmniFocus backup or its CSV export.
audience: user
section: Switch from another app
specs: [data-import]
screens: []
order: 25
---
# Switch from OmniFocus

OpenTodo reads two OmniFocus files. A backup holds everything, folders, repeats and the order of your actions included, so use it when you can. The CSV holds only what the window shows and has no repeats or folders, but it is the only export on iPhone and iPad.

## Export from OmniFocus

A backup, on a Mac:

1. Choose **File → Export**, pick **Backup Document** and save it. A recent automatic backup works too (**File → Show Backups**).
2. The backup is a folder: right-click it in Finder and choose **Compress**. Upload the ZIP.

If the preview says the database is encrypted, OpenTodo cannot read that backup: use the CSV instead.

A CSV, on a Mac:

1. In OmniFocus, open the **Projects** perspective and show everything you want to bring: choose **View → Show All** (or set the filter to **All**), and expand the folders. The export contains only what the window shows.
2. Choose **File → Export**, pick **Comma Separated Values (CSV)** as the format, and save the file. **CSV UTF-16** works too.

On iPhone or iPad, open **Settings → Database → Export to CSV**.

## Import into OpenTodo

1. Open **Settings → Data → Import data** (or press `g` then `Shift+I`).
2. Choose the ZIP of the backup, or the CSV file. The preview shows **OmniFocus (backup)** or **OmniFocus (CSV)**.
3. Pick the time zone you used OmniFocus in (OmniFocus writes most dates in UTC), check the warnings and select **Import**.

## What carries over

- From a backup: folders as parent projects, repeat rules (repeating from completion too), every tag, and the order of folders, projects and actions.
- Projects; done and dropped projects arrive archived, on-hold projects active with a warning.
- Actions, and action groups as tasks with subtasks, in their project. Actions outside a project go to your Inbox (or the project you choose as the target).
- Tags (or the context of OmniFocus 2) become labels.
- Due dates with their time, defer dates as start dates, and completion dates. With OmniFocus 4.7's planned dates, the planned date becomes the due date and the due date the [deadline](../tasks-and-projects.md#deadlines).
- Estimated durations, flagged actions as priority 1, and notes.
- Each action remembers where it came from, so importing a newer export of the same kind skips what is already there. Pick one kind: a backup after a CSV of the same data imports it twice.

The full mapping is in [Import formats](../import.md#omnifocus-backup-omnifocus-backup) (backup) and [here](../import.md#omnifocus-omnifocus-csv) (CSV).

## What does not

- Attachments, review intervals, perspectives and the order of a sequential project; [project flows](../project-flows.md) make a project sequential again.
- A repeat OpenTodo cannot express (the preview names it).
- From the CSV: repeat rules and folders, which it does not contain, and items hidden in the window when you exported.
