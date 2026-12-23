# Proposal

## Why

A person who keeps every task in Obsidian with the Tasks plugin asked for a true two-way sync of all the tasks across a whole vault, with the vault's folders as projects (#3533). Today the plugin sends single lines, and `ot vault` and the plugin's folder sync keep one folder in OpenTodo's own layout, one file per project, written by OpenTodo; adopting a whole vault would make every daily note a project.

## What Changes

- A vault can be a **whole Obsidian vault** (`ot vault init --whole <dir>`, or "The whole vault" in the plugin's Folder sync). Its folders are projects (a folder matches a live project of the same name under the parent folder's project, else a new one), task lines stay in the notes where they are written, and a line with `[project:: Name]` belongs to that project.
- A sync changes only task lines: a new line gets its `🆔`, and a line whose task changed in the app is written again from the app; every other byte of a note stays as it is. It never adds front matter and never creates, moves, renames or removes a note. Tasks without a line (made in the app, or whose note was deleted) are added to `OpenTodo.md` in their project's folder, or at the top of the vault.
- A task moved to another project in the app keeps its line, which gets `[project:: …]`.
- Safety: the templates folders (core Templates, Templater), Obsidian's excluded files, code blocks and quotes are never read; with the Tasks plugin's global filter only lines with it are tasks; each note is copied to `.opentodo/backup/` before its first change; a sync that would trash more than 20 tasks stops and changes nothing until the person allows it (`--allow-trash`, or "Move them to the Trash"); the plugin shows a preview (task lines, folders, notes) before turning it on.
- The text under a line, headings as sections, and a line's nesting after it exists stay the note's own: only the line's own fields sync.

Out of scope: headings as sections, renaming a folder as renaming its project (a renamed folder makes a new project), project colours and icons in the vault, TaskNotes and standalone notes in a whole vault, checkbox lines other than `- [ ]`.

Roadmap: none (an enhancement of the existing vault sync); GitHub issue #3533. No op field, route, setting, environment variable or dependency.

## Capabilities

### Modified Capabilities

- `markdown-vault`: the whole-vault mode, its merge and its safety rules.
- `obsidian-plugin`: turning the whole vault on with a preview, and the trash brake in the settings tab.

## Impact

- `internal/vault/whole.go` (new), `engine.go`, `state.go`, `task.go`, `merge.go`; shared vectors `testdata/sync/whole-*.json`.
- `obsidian/src/vault/whole.ts` (new), `engine.ts`, `merge.ts`, `task.ts`, `state.ts`, `types.ts`; `obsidian/src/vaultSync.ts`, `vaultTab.ts`, locales.
- `internal/cli/cmd_vault.go`, `commands.go` (`--whole`, `--allow-trash`, exit code `vault_trash`), schema golden.
- Docs: `docs/vault.md`, `docs/obsidian.md`, `docs/cli.md`.
