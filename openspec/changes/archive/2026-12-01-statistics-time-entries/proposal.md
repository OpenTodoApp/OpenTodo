# Proposal

## Why

GitHub issue [#2392](https://github.com/OpenTodoApp/OpenTodo/issues/2392): "Overview of today tracked time entries". The reporter wants to see the time entries recorded today in one place, and go from there straight to each task to adjust what was recorded.

Today, entries can only be read one task at a time, in the task's Time tab. Today's header gives a total (`3h planned · 1h 20m tracked`) with no way to see what makes it up. Statistics counts the same entries in its Tracked tile and exports them as a CSV, but lists none of them. It has no period shorter than a week either.

The owner's direction: no new section or page. Statistics becomes the one place to see, correct and download time.

## What Changes

- **A list of time entries in Statistics.** Directly under the tiles, the period's own time entries, newest first. Each row shows the task, the start and end, the duration and the note. Activating a row opens the task on its Time tab, where editing already works. It counts only the user's own entries on live tasks, as the Tracked tile does. A running entry counts up. The ten newest rows show first, and **Show more** adds more. When the period has no entries, the list is left out.
- **A Today period.** The period chooser offers Today first: This week, This month, This quarter, This year and Last week follow. Today is the user's logical day (their day start applies) up to now, and it is compared with yesterday. This week stays the default.
- **Export covers Today.** "Export time entries" already exports the chosen period, so with Today chosen it downloads today's entries (`time-entries-2026-12-01-2026-12-01.csv`).
- **Today's tracked total links to Statistics.** In Today's header, `1h 20m tracked` becomes a link that opens Statistics on Today. The planned half stays plain text. On a phone the link sits in the header's lead line, which the phone screens draw from the same header.
- **Statistics can be opened on a period by address.** `/stats?period=today` opens Statistics on Today without changing the period this device remembers. The Today header's link uses this address.

No new page, sidebar entry, shortcut, op, field, route on the server or setting. No dependency. Nothing is **BREAKING**: no op log format change and no environment variable.

### Out of scope

- Custom date ranges, and any period beyond the six listed.
- Editing in the list itself (start, end, note, delete): that stays in the task's Time tab.
- Clients, rates and invoices.
- Other members' entries in the list. The list shows the user's own entries, as Statistics counts them.
- A new sidebar entry or page for time.
- Changes to the server's CSV, the HTTP API, `ot time`, MCP tools and the in-app assistant.
- Phone-specific code: the phone screens draw the shared Statistics screen and the shared Today header. `web/src/phone` is not edited (design D9).

### ROADMAP

This change is not part of an existing milestone. It adds a row to **Next** in `ROADMAP.md` (`statistics-time-entries`, #2392) and builds on the shipped `time-tracking` and `stats-dashboard` changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `statistics`: the Today period ("Periods and comparison", "Period choice on a phone", "Dashboard panels" for the one-day Keeping up), the export of the chosen period including Today ("Time entries export"), and two new requirements: "Time entries list" and "Opening Statistics on a period".
- `time-tracking`: "Tracked time on rows and in Today": the tracked figure in Today's header is a link to Statistics on Today.

## Impact

- `web/src/lib/stats.ts`: a `today` period kind, first in `PERIOD_KINDS`, with its range and comparison (yesterday).
- `web/src/lib/dashboard.ts`: the model's one pass keeps the user's counted entries, newest first. The period slices them, as it slices the per-day figures.
- `web/src/app/review/StatsView.tsx`: the period chooser with six options and a new width threshold (`PERIOD_ROW_REM`), a `TimeEntries` panel under the tiles, the one-day Keeping up sentence, and reading the period from the address.
- `web/src/app/task-detail/TimeTab.tsx`: the entry's line (duration, day, start–end, note) moves to a shared component that the Statistics rows reuse. The Time tab looks the same.
- `web/src/app/task-detail/taskTab.ts` (new) and `ConversationTabs.tsx`: the remembered tab and a way to open a task on a given tab.
- `web/src/app/router.ts`: `{ view: 'stats', period? }` ↔ `/stats?period=<kind>`.
- `web/src/app/task-list/useListScreen.tsx` and `web/src/lib/time.ts`: Today's header meta as nodes, with the tracked half as a link.
- `web/src/app/review/timeExport.ts`: unchanged in behaviour. It receives the new period.
- Docs: `docs/statistics.md`, `docs/time-tracking.md`, the Statistics screenshots (`docs/images/stats-*.webp`) and the UI baselines of the "Screens/Review and statistics" stories.
- A few new interface strings ("vs yesterday", the one-day Keeping up sentence, the list's accessible names). "Today", "Time entries" and "Show more" already exist.
- Server, sync, op schema, API, CLI and MCP: no change.
