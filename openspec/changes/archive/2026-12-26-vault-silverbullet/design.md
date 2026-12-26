# Design

## One engine, two ways to write a line

The merge, the plan and the file rules stay the same; what differs is how a line is read and printed, where a project's file goes and how long `watch` waits. A `Format` value (`""` for Obsidian, `"silverbullet"`) is stored in the state file and reaches every place that reads or prints a task line: `Format.taskHead`, `parseLine` and `printLine` call the existing Obsidian functions unchanged for `""`, so an Obsidian vault reads and writes the same bytes as before (the shared line and sync vectors keep passing). The tokenizer and the title escaping take the field recogniser as a parameter: `fieldAt` for Obsidian, `sbFieldAt` for SilverBullet.

## The SilverBullet line

- Fields are attributes `[name: value]`. Values are written as YAML double-quoted strings (numbers and booleans bare: `[priority: 1]`, `[evening: true]`), so dates and times stay strings in SilverBullet's queries (`09:00` unquoted is not a string in YAML). They are read with one colon or two, in double or single quotes or bare. A read-only value round-trips exactly, quotes and brackets included.
- Names: `due`, `time`, `tz`, `start`, `someday`, `deadline`, `estimate`, `evening`, `daypart`, `span`, `energy`, `sector`, `priority` (1–3; 4 is not written), `repeat`, `blocked` (ids separated by commas), `created`, `completed` (SilverBullet's `done` is its own flag), then the read-only `origin`, `location`, `tracked`, `field:<name>`, and `ot` for the id, last. `ot` rather than `id`, which people may already use.
- An attribute the vault does not know, one with an empty value (`[due: ]` while typing), a priority in words (`[priority: high]`) and `[[links]]` are unknown text, kept after the title as today. Obsidian's emoji are plain text in this format.
- Order on print: title, unknown text, tags, attributes, id.
- The bullet (`*`) and a custom state are kept in `State.Marks` like the unknown text in `State.Extra`, so a line printed again from the app keeps them. A task completed in the app prints `[x]`; reopened, it gets its custom state back.
- A note's own checklist is printed `+ [ ]`, because SilverBullet reads `*` items as tasks.
- `- [ ]` or `* [ ]` with nothing after it is not a task: SilverBullet saves while the title is being typed, and an untitled task would get an id written into the line being edited.

## Files

`Layout` keeps a project with sub-projects at `<name>.md` and puts the sub-projects in `<name>/`. A page in a folder belongs to the project of the page beside the folder; `Work/Work.md` is a sub-project named Work, never Work's own page. `Library/` is fenced off like `Notes/`, and a top-level project with sub-projects named Library gets `Library 2/`.

## Watch

`--quiet` replaces the fixed one-second wait for a changed file to hold still. Default 1 s for Obsidian (unchanged), 10 s for SilverBullet, which autosaves about a second after each pause in typing. It is a plain wait on the existing snapshot check, so it applies to wake-ups from the app the same way.

## Safety

The format decides whether `🆔` or `[ot: …]` is a line's id. A reader that does not know the format would see every SilverBullet line as new and create its task twice. So a SilverBullet vault's state is written as version 3, which `ot` before this change and the Obsidian plugin refuse ("update"); an Obsidian vault is still written as version 2, so moving it between `ot` and the plugin works as before. An unknown format name in the state is refused the same way. TaskNotes and `--whole` refuse the format.

## Data model

No op field, entity or route. The state file gains `format` and `marks` (omitted for Obsidian). No dependency; no effect on image size or memory.
