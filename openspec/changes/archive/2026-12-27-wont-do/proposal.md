# Proposal

## Why

A person asked for two things: "better integration with Obsidian" and "I cannot mark tasks as won't do, which is a bummer". OpenTodo has no way to close a task that will not be done: the only choices are Complete, which counts it as done (Done today, statistics, the day's close, streaks), and Move to Trash, which loses it. People who keep a record of their decisions want "I decided not to do this" kept apart from both.

The state already exists. A skipped occurrence of a series is a task with `completed_at` set and `skipped` true: lists already draw it faint without a strike, and Done today, statistics, the briefing, project health, the digest and the assistant's completed queries already leave it out. Only a command to reach that state for any task is missing.

The same gap shows in the two text formats that carry task state. Obsidian Tasks writes a cancelled task as `- [-] … ❌ <date>`: the vault does not read that line as a task at all, so cancelling a line in Obsidian loses the task from a synced folder. CalDAV's `STATUS:CANCELLED` reads as completed, so a client's "cancelled" becomes "done".

## What Changes

- **Won't do.** A task's menu (the task page's menu and every list's row menu, which the native lists open through More actions) and the bulk bar offer **Won't do** next to Complete, for open tasks. It closes the task with `skipped` true, its open subtasks the same way, in one undoable batch with a toast. A recurring task skips its current occurrence instead, as Skip already does. Reopen undoes it as for a completed task.
- **How it looks.** A won't-do task sits among completed tasks, faint, without a strike, its circle holding a dash instead of a check, and its accessible name says "Won't do". The task page's title is faint without a strike.
- **Obsidian and the vault.** A line `- [-]` is a task line: it reads as won't do, with the `❌` date as its closing date; a won't-do task is written `- [-] … ❌ <date>`. Ticking `[-]` on a recurring line skips the current occurrence. Both engines (Go `internal/vault`, the plugin's `obsidian/src/vault`) change together, pinned by the shared line vectors. The SilverBullet format, which has no cancelled checkbox, is unchanged.
- **CalDAV.** A won't-do task is served with `STATUS:CANCELLED`; a VTODO sent with `STATUS:CANCELLED` closes the task as won't do.
- **Assistant and MCP.** `complete_tasks` takes `wont_do: true`.

Not **BREAKING**: no new op field (`skipped` exists), entity, route, mandatory env var or dependency.

Out of scope: importers (Linear, Things, TickTick keep mapping cancelled to completed); a filter or saved-view term for won't do; a keyboard shortcut; the SilverBullet format; a separate count of won't-do tasks in statistics.

Roadmap: none; ROADMAP.md is unchanged (maintainer's decision, 2026-12-22).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-management`: new requirement "Won't do".
- `markdown-vault`: new requirement "Won't do in files".
- `caldav-sync`: new requirement "Cancelled tasks".

## Impact

- Web: `web/src/lib/bulk.ts` (plan and action), `web/src/app/bulk/BulkActions.tsx`, `web/src/app/task-detail/TaskActionsMenu.tsx`, `web/src/app/TaskRow.tsx`, `web/src/app/task-detail/TaskHead.tsx`, the catalogs.
- Server: `internal/vault` (line grammar, projection, merge, recurring), `internal/caldav` (encode, decode), `internal/agenttools` (`complete_tasks`).
- Plugin: `obsidian/src/vault` (same changes as `internal/vault`).
- Docs: `docs/` task guide, the vault and Obsidian guides, CalDAV.
