---
title: "Settings: Data"
summary: "The AI, Integrations and Data sections of Settings: the assistant, MCP, API tokens, CalDAV, calendar feeds and sync, webhooks, export, import, attachments and archived projects."
audience: user
section: Guides
specs: []
screens: [settings/integrations#integrations, settings/caldav#integrations, settings/webhooks#integrations, settings/tokens#integrations, settings/ai#integrations, settings/assistants#integrations]
order: 143
---

# Settings: Data

<picture><source srcset="images/import-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/import-light.webp" alt="Settings, the import page: a file picker for an export from OpenTodo or another app, and the list of supported formats."></picture>

The **Connections** and **Data** groups of [Settings](settings.md) connect OpenTodo to AI and other tools, and manage your data.

## AI

The **AI** section of [Settings](settings.md) holds six pages, one per concern:

- **Assistant**: the in-app assistant, when the server owner has turned it on — your consent, which assistant you use (the server's, or your own Anthropic, OpenAI or Gemini provider, model and key, if allowed), this month's usage, and (for the owner) the server's provider, models, keys and monthly allowance. See [AI assistant](assistant.md) and [Assistant settings](assistant-settings.md).
- **Routines and memory**: consent for routines that use Ask AI or Summarise steps, and short facts the assistant remembers across conversations, synced across your devices. See [Assistant memory](assistant-memory.md).
- **This device**: **Small changes without review**, **Suggest after adding**, and **Clear conversations on this device** — all stored only on the device you are on.
- **Connected apps**: external AI apps such as Claude, Cursor or ChatGPT that read and change your tasks through MCP, or sign in with OAuth. Turning **Changes to my tasks** off stops all connected apps from writing at once without revoking their tokens. See [AI assistants (MCP)](mcp.md).
- **Agent accounts**: dedicated bot identities you can invite to shared projects and assign tasks to, with their own API tokens or remote A2A delegation. An agent sees only projects it is invited to, and every change carries its name.
- **API tokens**: personal keys for scripts and the `ot` command-line client. A token is shown once, when you create it. See [HTTP API](api.md) and [Command-line client](cli.md).

## Integrations

One page per tool, each row with its state (**Webhooks · 2**). Some need the server owner to switch them on.

- **Calendars**: **CalDAV apps** (Apple Reminders, Thunderbird, Nextcloud Tasks, with per-device app passwords), **Feeds** (subscribed calendars and private task feeds) and **Sync** (two-way sync with CalDAV, Google or Microsoft calendars), as tabs. See [Calendar apps](caldav.md), [Calendar feeds](calendar-feeds.md) and [Calendar sync](calendar-sync.md).
- **Issues**: open GitHub or GitLab issues assigned to you become tasks that complete when the issue closes. The server owner turns it on here. See [Issue import](issue-import.md).
- **Webhooks**: a signed message to another service, such as Home Assistant or n8n, when tasks and projects change. The owner's **Allow private network targets** lets receivers on your LAN or the server itself be reached; leave it off on a public server. See [Webhooks](webhooks.md).
- **Links to other apps**: custom URL schemes such as `zotero` or `obsidian:open` that OpenTodo lets you click in notes and tasks. See [Links to other apps](app-links.md).

## Data

**Download export (JSON)** saves everything you can see in one file, the Trash included; **Download export with files (ZIP)** adds your attached files. **Readable copy** saves tasks and notes as CSV, and with encryption on a decrypted JSON export. **Import data** brings in tasks from a file. See [Import and export](import-export.md). **Attachments** shows how much of your total your files use (see [Attachments](attachments.md)), next to this device's sync status.

**Projects**: archive projects automatically after 30 days without open tasks. **Show archived projects** opens the Projects page at its archived projects, where **Restore** brings one back. See [Archived projects](archived-projects.md#bring-back-an-archived-project).
