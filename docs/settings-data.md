---
title: "Settings: Data"
summary: "The Integrations and Data sections of Settings: CalDAV, calendar feeds and sync, webhooks, API tokens, export, import, attachments and archived projects."
audience: user
section: Guides
specs: []
screens: [settings/integrations#integrations, settings/caldav#integrations, settings/webhooks#integrations, settings/tokens#integrations]
order: 143
---

# Settings: Data

<picture><source srcset="images/import-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/import-light.webp" alt="Settings, the import page: a file picker for an export from OpenTodo or another app, and the list of supported formats."></picture>

The **Connections** and **Data** groups of [Settings](settings.md) connect OpenTodo to other tools and manage your data. The AI section has [its own page](settings-ai.md).

## Integrations

One page: **Calendars**, then the other tools below it, each with its state (**Webhooks · 2**), opening on its own page. Some need the server owner to switch them on.

- **Calendars**: **CalDAV apps** (Apple Reminders, Thunderbird, Nextcloud Tasks, with per-device app passwords), **Feeds** (subscribed calendars and private task feeds) and **Sync** (two-way sync with CalDAV, Google or Microsoft calendars), as tabs. See [Calendar apps](caldav.md), [Calendar feeds](calendar-feeds.md) and [Calendar sync](calendar-sync.md).
- **Issues**: open issues assigned to you in GitHub, GitLab, Jira, Linear, Trello and other trackers become tasks that complete when the issue closes. The server owner turns it on here. See [Issue import](issue-import.md).
- **Webhooks**: a signed message to another service, such as Home Assistant or n8n, when tasks and projects change. The owner's **Allow private network targets** lets receivers on your LAN or the server itself be reached; leave it off on a public server. See [Webhooks](webhooks.md).
- **Your apps**: the addresses of your OpenTodo Family, OpenTodo Read and OpenTodo Wall, whose icons are then at the foot of the sidebar. See [Your apps](your-apps.md).
- **Links to other apps**: custom URL schemes such as `zotero` or `obsidian:open` that OpenTodo lets you click in notes and tasks. See [Links to other apps](app-links.md).
- **API tokens**: personal keys for scripts, the `ot` command-line client and AI apps. A token is shown once, when you create it; its access is **Full access**, **Read only**, **AI app** or **Admin**. See [HTTP API](api.md) and [Command-line client](cli.md).

## Data

**Download export (JSON)** saves everything you can see in one file, the Trash included; **Download export with files (ZIP)** adds your attached files. **Readable copy** saves tasks and notes as CSV, and with encryption on a decrypted JSON export. **Import data** brings in tasks from a file. See [Import and export](import-export.md). **Attachments** shows how much of your total your files use (see [Attachments](attachments.md)), next to this device's sync status.

**Projects**: archive projects automatically after 30 days without open tasks. **Show archived projects** opens the Projects page at its archived projects, where **Restore** brings one back. See [Archived projects](archived-projects.md#bring-back-an-archived-project).
