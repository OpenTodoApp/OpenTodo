---
title: Import and export
summary: Download everything you have as one file, and bring tasks in from a spreadsheet, another OpenTodo server or other task apps.
audience: user
section: Guides
specs: [data-import, readable-export]
screens: [settings/data#download-everything]
order: 120
card: import
---
# Import and export

<picture><source srcset="images/import-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/import-light.webp" alt="The Import data screen with a file picker, the format and options, and the list of past imports."></picture>

Your tasks are yours: download all of them at any time, and bring tasks in from other places.

The export includes your [automation rules](automations.md) (`rules`), and importing your own export restores them with their ids. The same goes for [memory](assistant-memory.md) (`memory`).

## Download everything

Open **Settings → Data** and select **Download export (JSON)** in the **Export** row. You get one file with all your projects, sections, tasks, labels, reminders, saved views, [saved locations](locations-and-places.md), [time entries](time-tracking.md) and their [workspaces](workspaces.md), the Trash included. Shared projects are included too.

The file is plain JSON: keep it as a backup or load it into another OpenTodo server. Every 1.x server imports a file written by any earlier version ([stability and compatibility](stability.md)).

The JSON file lists your [attachments](attachments.md) but doesn't contain the files. To take the files with you, select **Download export with files (ZIP)** instead: you get the same JSON file plus every attached file, in one ZIP. Importing the JSON file alone brings back links and the names of files, but not the files themselves.

Your server's owner can also set up automatic [backups](backups.md) of the whole server. A [Markdown vault](vault.md) is not an export: it leaves out comments, attachments and time entries.

## Readable copy

**Tasks (CSV)** and **Notes (CSV)** in the **Readable copy** row save spreadsheet files; the tasks file names each task's workspace and imports again as CSV. A cell starting with `=`, `+`, `@` or a `-` that doesn't begin a list or a number gets a `'` in front so spreadsheets don't run it; import removes it. With [end-to-end encryption](e2ee.md#exports) on, the row also offers **JSON**: the export with your text decrypted on this device, never sent to the server. It imports like any export, [even into an encrypted account](import.md#own-export-opentodo). These files aren't encrypted, so OpenTodo asks first. Sync first: items not on the server yet are left out.

## Import from another app

Open **Settings → Data**, select **Import data** (or press <kbd>g</kbd> then <kbd>Shift</kbd>+<kbd>I</kbd>) and choose a file: an **OpenTodo export**, a **CSV file** with a `title` column, or a **JSON export from another task app**. Nothing is written straight away: you check the detected format, choose the options and read a preview. The tasks reach all your devices on their next sync.

[Import step by step](import-steps.md) walks through the preview and the options; the [import formats reference](import.md) has each format and how fields are mapped.

## Templates

A template is a project saved as a small file in the export format. **Save as template…** in a project's menu writes one; **+** next to **Projects**, then **From a template…**, starts a fresh project from it. The downloads on [open-todo.app/templates](https://open-todo.app/templates) are template files too. [Project templates](templates.md) has the details and the difference from Import.

## Duplicates

Importing the same file twice won't double your tasks: rows OpenTodo imported before, and tasks that look like ones you already have, are skipped unless you choose **Import them anyway**. See [Duplicates](import-steps.md#duplicates).

## Undo an import

Every import appears under **Past imports**. **Undo** removes everything that import created and leaves the rest alone. See [Undo an import](import-steps.md#undo-an-import).

## Good to know

Import needs a connection to your server. Files can be up to 20 MB and 50,000 rows, unless your server allows more. Your own export brings back your comments and reactions, not other people's; note mentions come back with the task. Time entries come back from your own export, except entries another member tracked. Workspaces come back by name; their members and groups don't. The [full list](import-steps.md#good-to-know) covers the rest.
