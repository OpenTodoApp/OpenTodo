# Proposal

## Why

People who keep their notes in SilverBullet (a self-hosted Markdown editor, issue #3465) want their tasks next to their notes, as `ot vault` does for Obsidian. The sync fits, but the files follow Obsidian's conventions: SilverBullet cannot query Obsidian Tasks' emoji (`📅`, `🆔`, `⏫`), reads `* [ ]` tasks and custom states such as `[DOING]` that the vault ignores, keeps a page beside the folder of its sub-pages rather than inside it, and saves while the person types. Checked against SilverBullet's documentation (December 2026): attributes are `[name: value]` with YAML values (`[name:: value]` is read too), `done` is SilverBullet's own completion flag, task states are any text without `:`, and `Library/` holds the space's own configuration pages.

## What Changes

- `ot vault init --format silverbullet` makes a vault in the SilverBullet format. Obsidian stays the default and existing vaults do not change.
- Task lines use SilverBullet attributes: `- [ ] Submit statistics #work [due: "2026-12-21"] [priority: 1] [ot: "<id>"]`, with the id last as `ot` and the completion date as `completed`. One colon or two, quoted or not, are read.
- `-` and `*` lines are tasks and keep their bullet; a custom state (`[DOING]`) is an open task and stays as written; `x` and `X` are done. A line with nothing after the checkbox is not a task yet.
- A project with sub-projects stays `Work.md`, with its sub-projects in `Work/`, so its page keeps its name and links to it keep working. `Library/` is never read and no project folder is put there.
- `ot vault watch --quiet <duration>` reads a changed file only once it has not been saved for that long: 1 second by default, 10 seconds in a SilverBullet vault.
- The state file of a SilverBullet vault is version 3, so an older `ot` or the Obsidian plugin refuses it rather than read its lines as Obsidian lines; an Obsidian vault's state stays version 2.

Out of scope: `--whole` and TaskNotes stay Obsidian-only and are refused with the SilverBullet format; a `[[link]]` on a line does not become the task's origin (the issue's optional point, later if asked); custom states SilverBullet users define as done (`taskState.define { done = true }`) are open tasks for the vault; the Obsidian plugin is unchanged.

Roadmap: none (an enhancement of the existing vault sync); GitHub issue #3465. No op field, route, setting, environment variable or dependency.

## Capabilities

### Modified Capabilities

- `markdown-vault`: a vault can be in the SilverBullet format; `watch` takes `--quiet`.

## Impact

- `internal/vault`: new `format.go`; `line.go`, `doc.go`, `layout.go`, `render.go`, `merge.go`, `plan.go`, `engine.go`, `task.go`, `state.go`, `tasknotes.go`.
- `internal/cli/cmd_vault.go`, `app.go`.
- `docs/vault.md`, `docs/cli.md`; changelog fragment.
