## Context

The importer reads a file with a profile into rows and plans them as ops (`internal/importer`). Notes rows exist only in the own export, planned verbatim. Foreign rows are planned by `planForeign`, which knows projects, labels and tasks.

## Goals / Non-Goals

**Goals:** the common ways notes leave other apps (a folder of Markdown files, an Evernote export) become OpenTodo notes with titles, labels and links kept.

**Non-Goals:** attachments and images (counted only); folders as projects; Notion pages as notes (its importer reads databases as tasks); Apple Notes' database.

## Decisions

### D1 Note rows in the foreign plan
A row of kind `note` from a foreign profile becomes a standalone note: title, Markdown text, labels by name (created when missing, like task labels), the target project when one is chosen, else none; created time from the file when given. A note row remembered from an earlier import of the same file is skipped; undo removes the notes like tasks.

### D2 Formats
`markdown-notes` is never detected from bytes (any text is Markdown): a ZIP whose files include `.md` and no file another profile reads, or one upload whose name ends in `.md` or `.markdown`. Hidden folders (`.obsidian/`, `.trash/`) are skipped; other files are counted in a preview note. Title: front matter `title`, else a first line `# …`, else the file name (a TextBundle's folder name). Tags: front matter `tags` plus inline `#tags` outside code, not all digits; at most 10, with a warning. `enex` is detected by `<en-export` near the start; ENML is parsed with `x/net/html` and written as Markdown; `en-todo` becomes a checklist line; encrypted text is left out with a warning; the source URL becomes a link at the end.

### D3 Wiki links
After every note of the upload has its id, `[[Title]]`, `[[Title#Heading]]` and `[[Title|text]]` naming another note of the upload (title, case ignored) become `[text](?note=id)`, the app's own note links, so Linked references work at once. Others keep their text; embeds `![[…]]` stay as written.

## Risks / Trade-offs

- A folder with thousands of notes → the archive limits (1,000 entries) and row limit apply as for every import.
- Front matter is read with a few keys only, not a YAML parser → enough for title, tags and dates; anything else stays out of the note.
