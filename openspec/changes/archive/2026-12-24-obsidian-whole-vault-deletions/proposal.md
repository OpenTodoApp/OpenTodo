# Proposal

## Why

The person who asked for the whole-vault sync (#3533) tried it in 1.28.0 and found it is not yet a 1:1 copy. Reproduced in both engines: a task deleted in OpenTodo keeps its line in the note, and from then on edits to that line are silently ignored; and a task line deleted from a note that does not end with a line break (most Obsidian notes) is held for five minutes as a "file being saved" before its task goes to the Trash, so the deletion looks lost.

## What Changes

- A task trashed or purged in the app loses its line in a whole vault, as it already does in a vault folder: a line edited in the note since the last sync is kept in `.opentodo/conflicts/<note>`. Only the line goes; the text under it and the note stay. Restored from the Trash, the task gets a line in `OpenTodo.md`.
- The trash brake also counts these lines: a sync that would take out more than 20 lines of tasks trashed in the app stops and changes nothing until allowed (`--allow-trash`, or the plugin's button).
- In a whole vault only a note emptied entirely is held as being saved; a note that got shorter is read at once, so a deleted line trashes its task on that sync.

Out of scope: tasks trashed in the app before this change keep their lines (the sync cannot tell them from lines it should keep); a deleted completed line still only leaves the file (unchanged rule); a restored task's line goes to `OpenTodo.md`, not back to its old note.

Roadmap: none (an enhancement of the existing vault sync); GitHub issue #3533. No op field, route, setting, environment variable or dependency.

## Capabilities

### Modified Capabilities

- `markdown-vault`: a whole vault removes the lines of tasks trashed in the app, under the brake, and holds only emptied notes.
- `obsidian-plugin`: the brake's status names lines to take out.

## Impact

- `internal/vault/whole.go`, `engine.go`; `internal/cli/cmd_vault.go`, `commands.go`; shared vectors `testdata/sync/whole-*.json`.
- `obsidian/src/vault/whole.ts`, `engine.ts`, `types.ts`; `obsidian/src/vaultSync.ts`, `vaultTab.ts`, locales; plugin budget.
