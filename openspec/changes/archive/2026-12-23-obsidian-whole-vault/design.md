# Design

## Context

The vault engine (`internal/vault`, and its TypeScript twin in `obsidian/src/vault`) owns its files: it re-renders a project file whole, adds front matter, writes files for projects made in the app and removes files of archived ones. A person's own vault cannot be handled that way.

## Decisions

### D1. A mode of the same engine, not a new engine

`State.Whole` switches the merge and the write: `mergeWhole` maps each changed note to its folder's project and reuses the line placement, the per-field merge (`mergeTask`), label creation, recurrence and the removed-line rule; `planWhole` replaces the file printer. Pull, push, clocks, ops, ownership, half-saved files, iCloud placeholders and encryption are unchanged. Both engines run the same shared vectors (`whole-*`).

### D2. Only changed lines are written

A note is patched line by line: a line keeps every byte unless its task changed in the app since the last sync (then it is printed from the app, keeping its indentation and the text the vault does not understand) or it is new (then ` 🆔 <id>` is appended). A line whose fields mean what the app says is never reformatted. Line ends (`\r\n`) are kept.

### D3. Folders are projects; `[project:: …]` overrides

A folder's project is remembered in `State.Folders`. On first sight a folder matches a live project of the same name (case ignored) under the parent folder's project, so an existing Work project is reused; otherwise a project is created. A folder without task lines makes no project. A line may name its project with `[project:: Work/Acme]` (a path from the top, or a unique name; `Inbox` for the Inbox). A task moved in the app gets that field instead of its line moving, so no line ever leaves a note.

### D4. Only a line's own fields

For a line that already has a task, the text under it (the task's note), its heading and its nesting are not merged: they stay the note's own, and the task's description, section and parent stay the app's. A new line's nesting makes it a subtask. This avoids rewriting prose under a line and avoids moving lines.

### D5. Tasks without a line

Open tasks of live projects and the Inbox that have no line anywhere (made in the app) are appended to `OpenTodo.md` in the folder of their project, or at the top of the vault with `[project:: …]` when the project has no folder. It is the one file the mode writes by itself. A note gone from the vault (deleted, moved out, or not yet synced to this device by another tool) is read as empty: its tasks are trashed under the brake, their ids kept in `State.Gone`, and a line that comes back with one of those ids restores its task. Putting them in `OpenTodo.md` instead would duplicate every line once a half-synced vault caught up.

### D6. Safety

Read nothing that is not a person's own task list: hidden folders, the templates folders (`.obsidian/templates.json`, Templater's `templates_folder`), Obsidian's excluded files (`userIgnoreFilters`, path entries), `State.Exclude`, code blocks and quotes; with the Tasks plugin's global filter tag only lines with it (the tag stays on the line and is not a label). A note over 1 MB or 5,000 task lines is skipped with a warning instead of stopping the sync. Each note is copied to `.opentodo/backup/<path>` before its first write. A sync whose ops would trash more than `MaxTrash` (20) tasks returns `TrashError` before any push or write; `Options.AllowTrash` runs it. The plugin shows a dry run's counts before turning the mode on.

### D7. A data-loss review before merging

An independent review of the diff, looking only for lost or corrupted note text, led to: a line is printed again only when its task changed in the app (`appChanged`, taken right after the pull), never on the sync that gives it its id, so text the app cannot represent stays; a read-only run keeps the state of changed and gone notes; notes on disk that are not read (excluded, too big, not plain UTF-8) keep their lines and state; a code block left open hides lines only until it is closed (restore through `Gone`); every note written keeps its permissions; a person's own `OpenTodo.md` is backed up; the plugin keeps a note saved during the sync (raced, with its fresh ids) like `ot vault`. A second review led to: a line printed again keeps what the app cannot say (unread dates and repeats, created date, unknown dependencies, tag spelling, a block id last); a line copied into another note becomes a new task; conflicts go to `.opentodo/conflicts/<note>` instead of a new note; ids given to a note saved during the sync skip code and quotes; a dry run warns when the brake would stop the sync; `OpenTodo.md` keeps its line ends and is never written while excluded. Shared vector `whole-safety`.

## Data model

No new op field or entity. `State` gains `whole`, `folders`, `exclude` and `gone` (omitted when empty, so older states read as before). In a whole vault `FileState` keeps only project, hash and size (no prefixes), so the state stays small for a vault of thousands of notes.

## Size and memory

No dependency. The plugin's bundle grows by about 6 KB (within its 400 KB budget). A sync reads every Markdown note of the vault that changed since the last sync; notes without task lines are recorded by hash so they are not parsed again.

## Risks

- A vault with many open tasks in the app gets them all in `OpenTodo.md` on the first sync: the preview counts them.
- Titles with `[[links]]` in the middle keep the words after the link as trailing text, as everywhere in the vault.
