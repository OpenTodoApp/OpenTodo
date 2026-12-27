# Proposal

## Why

Notes read like a list of tasks: rows of one size under a home of small cards, and an open note with a toolbar above it and a column of details beside it. The maintainer asked on 2026-12-27 to make standalone notes "look incredibly better, modern, stunning", with prototypes first.

Three clickable prototypes were reviewed the same day (computer and phone, light and dark). The maintainer chose "A · Sheets": the notes as a wall of small pages that can be read without opening them, and an open note as one sheet with nothing around it. The same day they asked for the API, the CLI, MCP and the docs to follow.

This change advances no ROADMAP.md item: the maintainer asked for it on 2026-12-27.

## What Changes

- **Notes open on the Sheets.** A wall of small pages: the picture, the title and the start of each note drawn as the note draws it. Today, From your notes and the pinned notes are its first sheets. The List, the Stream and the Graph stay, one choice away.
- **Projects over the wall.** All, then the projects that hold notes; choosing one is the search field's `in:` chip.
- **An open note is one sheet.** Project and labels above a large title, a reading column in the middle, pictures wider than the text. The writing bar is at the foot of the page, Insert first. The outline is a mark for each heading; the names come with the pointer or the keyboard.
- **Details when asked for.** The margin beside the note becomes the Details panel at every width.
- **Pins outside the app.** Notes tell whether they are pinned in the API, the CLI and MCP; `PUT` and `DELETE /api/v1/notes/{id}/pin`, `ot notes pin` and `unpin`, and a `pinned` filter in `list_notes` and `ot notes list`. MCP already pins with `set_favourite`.

## Out of Scope

- A cover or a colour a person picks for a note: a sheet shows what the note holds.
- Arranging sheets by hand: the order is the pins' and the chosen sort.
- Other notes' screens (project notes, task notes, the Stream's entries, the Graph).
- No new field, no migration, no dependency, no outbound request, no environment variable. Nothing is **BREAKING**: `/notes` keeps working, and every address stays.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `notes-page`: The Sheets, Projects over the Sheets, the modes, the note page, its toolbar and its details; Notes home is removed.
- `rich-text-editing`: Outline of a note.
- `standalone-notes`: Notes in the API, Notes in the CLI, Notes for AI agents: reads.

## Impact

- Web: `web/src/app/notes/` (`NoteSheet.tsx`, `ProjectChips.tsx`, `NotesPage.tsx`, `NoteEditor.tsx`, `NoteDetails.tsx`), `web/src/lib/noteSheet.ts`, `web/src/app/NotesEditor.tsx`, `web/src/index.css`.
- Server: `internal/httpapi/notes.go` (two routes), `internal/agenttools`, `internal/cli`.
- Docs: `docs/notes.md`, `notes-home.md`, `note-insert-and-details.md`, `note-outline.md`, `api.md`, `cli.md`, `mcp.md`, `design-decisions.md`.
- First load: the wall is in the Notes page's own chunk; measured with `make bundle-budget`.
