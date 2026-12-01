# Proposal

## Why

Every Inbox row carries a source line under its title (`inbox-triage` "Inbox source lines"). A task created through the REST API, which is also how the command-line client, the browser extension's Quick save and people's own scripts create tasks, reads "Added through the API · 2 h ago" (GitHub issue 2093). For someone who manages their tasks through the API, that line repeats on every row and says nothing about the task itself; the reporter asks to hide it or move it to the task's details.

The source line helps triage when it names something the task came from: a mail, a page, an issue, a calendar app, an import, an AI assistant. "The API" is how the task was written, not where it came from, and the task's History already names it: every change written by the server reads "API" there.

## What Changes

- An Inbox row of a task created through the API or the CLI, without an origin, reads "Added · 2 h ago", like a task typed into the app. The line no longer has an API kind or a code icon.
- The source stays in the task's details: History labels the creation "API", as it already does. No new UI, no setting.
- Every other source is unchanged, including "Added by an AI assistant" and the origins (an email, a page, an issue) that a task created through the API carries.
- "Added through the API" is removed from every catalog.

Out of scope: a setting to hide source lines, changes to History, the phone's rows (which show no source line), and other views (only the Inbox shows the line). Advances the ROADMAP's Inbox work (process the Inbox).

No new field, no op schema change, no new environment variable. Not **BREAKING**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `inbox-triage`: "Inbox source lines" no longer names the API; a task created through the API reads "Added", and its History names the API.

## Impact

- `web/src/lib/taskSource.ts` (the `api` kind removed), `web/src/app/TaskRow.tsx` (its icon).
- Catalogs: "Added through the API" removed from every language.
- Docs: none; `docs/process-the-inbox.md` and `docs/task-history.md` stay true.
- Baselines: none; the one story that stamps `'server'` (`taskList.stories.tsx`, the attic task) gives that task an email origin, so it still reads "From email".
- Phone: nothing under `web/src/phone` shows the line.
