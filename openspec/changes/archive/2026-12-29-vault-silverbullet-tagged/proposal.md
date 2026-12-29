# Proposal

## Why

People who sync their tasks with a SilverBullet vault folder (the format of vault-silverbullet, issue #3465) write tasks everywhere else in their space too: in a journal page, in the notes of a meeting, under a project's page. Only lines inside the synced folder are tasks today, so those checkboxes never reach OpenTodo, and ticking them in either app does not reach the other. A Reddit user who syncs both ways asked for exactly this (issue #3799): tagged items in meeting and project notes going to the right project, with a link back to their page and completion and dates in sync, and untagged items left alone. The maintainer chose this first step in Factory (OT-1485, on OT-1398): tagged lines from any page.

## What Changes

- `ot vault init --whole --format silverbullet <space>` makes a whole SilverBullet space a vault in which only lines tagged `#ot` are tasks; `--tag <name>` picks another tag.
- A tagged checkbox on any page becomes a task, gets `[ot: "<id>"]` and syncs both ways like a vault line, with its page as its origin ("Imported from SilverBullet", the page's name).
- Untagged checkboxes, prose, headings, code and quotes are never read or changed: the sync touches only tagged task lines, and keeps a backup of a page before its first change.
- A captured task is in the Inbox unless its line says `[project: "Work"]`; folders are not projects (a journal folder is not a project). A task moved in the app keeps its line, which gets `[project: "…"]`.
- Tasks made in the app are not written into the space; they reach SilverBullet through a vault folder, which the space never reads.
- The space's state is version 4, so an older `ot` refuses it rather than read every checkbox of the space as a task.

Out of scope: a direct server-to-server connection to SilverBullet and live views of tasks in pages (points 2 and 3 of OT-1398, which need a design first); a project chosen by a page setting or by tag (`#ot/work`); the Obsidian plugin and the Obsidian whole vault are unchanged.

Roadmap: none (an enhancement of the existing vault sync, within the scope rule); GitHub issue #3799, Factory OT-1398 / OT-1485. No op field, route, setting, environment variable or dependency. Not **BREAKING**.

## Capabilities

### Modified Capabilities

- `markdown-vault`: a whole vault in the SilverBullet format is a space whose tagged lines are tasks.

## Impact

- `internal/vault`: `whole.go` reads and writes lines in the vault's format, `engine.go` skips vault folders inside a space, `state.go` (tag, version 4), `format.go`.
- `internal/cli/cmd_vault.go`, `commands.go` (`--tag`), the schema golden file.
- `internal/origin` and `web/src/lib/taskOrigin.ts`: the app name SilverBullet for the origin.
- `docs/vault.md`, `docs/cli.md`; changelog fragment.
