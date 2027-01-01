# Proposal

## Why

A person who sent lines from their notes with the Obsidian plugin's **Send line** and then turns on **The whole vault: folders become projects** gets each sent task three times: the task they sent, a second task made from the line in the note, and a copy of the first task in `OpenTodo.md` because it has no line yet. The line carries `[opentodo:: <server>/?task=<id>]`, which the whole-vault sync did not read (reproduced with the shared sync vectors on main 993ed75f). Reported in GitHub discussion #3751 (Factory OT-1614); the maintainer asked to verify and fix it.

## What Changes

- **A sent line takes over its task.** In a whole vault, a task line without `🆔` whose `[opentodo:: <link>]` names a live task of the account that has no line yet gets that task's id instead of becoming a new task, and is not added again to `OpenTodo.md`.
- **The app's values win on that line.** The line was a copy made when it was sent, so it is written again from the app (title, dates, done, project as `[project:: …]` when it is not the folder's); the link stays. Only a tick made in the note while the task is open in the app reaches the app (done or won't do).
- **Otherwise as today.** A second line linking the same task, a link to a task not in the account, trashed or already on another line, and every line in a SilverBullet space, stay new tasks.
- **`[project:: Inbox]`.** A task moved to the Inbox in the app wrote `[project:: ]`, which names no project; it now writes `[project:: Inbox]`.

Not **BREAKING**: no op field, no migration, no environment variable, no dependency. The plugin's budget grows from 482 to 484 KB (482.4 KB).

Roadmap: none (a bug fix; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `markdown-vault`: a new requirement "Lines sent before in a whole vault".

## Impact

`internal/vault` (`placeTasks`, `mergeWhole`, `patchNote`, `mergeTask`) and the plugin's engine in `obsidian/src/vault` alike, the shared vector `whole-sent-lines`, `docs/vault.md`, `docs/obsidian.md`.
