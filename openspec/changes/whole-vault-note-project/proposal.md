# Proposal

## Why

After trying the Obsidian plugin, a person (GitHub discussion #3751, Factory OT-1614) wanted two things the whole vault does not give yet. A meeting note with ten tasks for one client needs `[project:: Clients/Acme]` on each line, because only a line or a folder can name a project; they asked to name it once, in the note's properties. They also missed that **The whole vault** already keeps tasks in the notes where they are written: the Folder sync settings speak only of one file per project. The maintainer pressed "Build it" on both points.

## What Changes

- **A note's `project` property.** In a whole vault, a note whose front matter has `project: <path or name>` puts its task lines that name no project of their own in that project, read like `[project:: …]` (`Inbox` too). A line's own `[project:: …]` still wins. A name that matches no project warns, and the folder stays the default. The note's folder is not made a project for that note. When a line is written again, a task in the note's project gets no `[project:: …]`, one moved elsewhere gets it. The sync never writes the property.
- **Folder sync says where tasks are kept.** The plugin's description adds that the whole vault keeps each task in the note where it is written, and the choice reads **The whole vault: tasks stay in your notes, folders become projects**, in every plugin language.

Out of scope: a `#project/subproject` tag naming a project, list or link (`[[…]]`) values of the property, the property in a SilverBullet space, and the "Mark the line done" send mode (its lines carry no link, so a whole vault cannot tie them to their task).

Not **BREAKING**: no op field, no migration, no environment variable, no dependency.

Roadmap: none (an enhancement of the whole-vault sync; ROADMAP.md stays unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `markdown-vault`: a new requirement "A note's project in its properties".
- `obsidian-plugin`: "The whole vault in the plugin" names the new label and the description.

## Impact

`internal/vault/whole.go` (`mergeWhole`, `notePID`, `noteProjectValue`) and the plugin's engine in `obsidian/src/vault/whole.ts` alike, the shared vector `whole-note-project`, `obsidian/src/vaultTab.ts` and `obsidian/locales/`, `docs/vault.md`, `docs/obsidian.md`.
