# Design

## D1. A space is a whole vault in the SilverBullet format

The whole Obsidian vault already does what a space needs: it reads task lines where they are written, patches only those lines byte for byte, keeps backups and conflicts beside its state, holds notes being saved and stops before trashing many tasks. A space reuses it, with the line reading and writing of the SilverBullet format (`Format.taskHead`, `parseLine`, `printLine`, `idSuffix`, `holdsID`) in place of the Obsidian ones. The format is the state's, so nothing changes for an Obsidian whole vault, and the Obsidian plugin's engine (which never opens a SilverBullet vault) needs no twin.

## D2. Only tagged lines, always

An Obsidian whole vault reads every task line unless the Tasks plugin has a global filter. A space always has a filter: its tag (`ot` unless `--tag` names another), stored in the state. A line is a task only when it carries the tag and has a title once the tag is taken off, so `- [ ] #ot` being typed is left alone. The tag is not a label; a line written again carries it as the page spelled it.

## D3. No folder projects, no tasks of its own

A space's folders hold journals and meetings as much as projects, so a folder never makes a project: a line's task is in the Inbox unless the line says `[project: "…"]` (SilverBullet's attribute syntax; `[project:: …]` reads too). The space writes no `OpenTodo.md`: tasks made in the app have no page in the space and reach SilverBullet through a vault folder, the way they do today.

## D4. A vault folder inside the space

The usual setup is a space with a vault folder `Tasks/`. Its lines carry `[ot: …]` and may carry `#ot`; read by both, a task would have two syncing devices on one line. The space skips every folder holding `.opentodo/state.json`, as it skips hidden folders and `Library/`. A captured task is then printed by the vault folder too, in its project's page, like every other task.

## D5. Origin

A task made from a line gets `origin = {kind: "import", provider: "silverbullet", id: <page>, title: <page>}`, the page being the path without `.md`. It is an existing kind (no schema change); the app names the provider "SilverBullet" (`importApps` in Go and `IMPORT_APPS` in TypeScript). An encrypted account gets it sealed as the JSON text, as the other clients write it. The line never shows `[origin: …]`: a rewritten line shows only the read-only values it already showed.

## D6. Older readers

`ot` from vault-silverbullet reads state version 3 and would run a version-3 space as an Obsidian-style whole vault, reading every checkbox. A space is written as version 4, which it refuses; a vault folder stays 3 and an Obsidian vault 2.

## Data model

No new op field; `origin` is an existing content field. The state gains `tag`. No dependency, no effect on image size or memory.
