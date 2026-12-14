## Why

People arrive with years of notes in another app. The importer brings tasks from many apps, and notes only from OpenTodo's own export, so moving notes means copying them one by one.

## What Changes

- Two import formats that create standalone notes: `markdown-notes` (a ZIP of a folder of Markdown files, or one `.md` file: Obsidian vaults, Bear's Markdown and TextBundle exports, Apple Notes through an exporter app) and `enex` (Evernote exports).
- Titles from front matter, a first-line heading or the file name; tags and inline `#tags` become labels; wiki links between imported notes become note links; Evernote's ENML becomes Markdown.
- Same two steps as every import: preview, then a background job with one undo; a second import of the same file skips the notes already imported. Images and attachments are counted in the preview, not imported.
- The Import screen accepts `.md`, `.markdown` and `.enex` and names both formats.

## Capabilities

### New Capabilities
- `notes-import`: importing notes from Markdown folders and Evernote exports.

### Modified Capabilities

## Impact

- Server: `internal/importer` profiles `profile_markdown.go`, `profile_enex.go`, note rows planned in `plan_notes.go` (foreign plan), the archive and single-file detection. Uses `golang.org/x/net/html`, already a dependency.
- Web: Import screen file types and format names; `ImportFormat`.
- Docs: `docs/import.md`.
