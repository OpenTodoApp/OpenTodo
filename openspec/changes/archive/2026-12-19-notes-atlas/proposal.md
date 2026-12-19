# Proposal

## Why

pixari tried the Studio notes (notes-studio) and found them hard to understand: little depth and information architecture, style and spacing errors, Stream entries stuck together and sometimes badly formatted (a formula with a scroll bar), too close to the old look for what notes can now do. From a third round of clickable prototypes (G Tela, H Atlante, I Flusso) pixari chose "H · Atlante" on 2026-12-19: a notes home, then each note as a full page with a margin, like a files app.

## What Changes

- The top of the Notes list becomes the notes home: Today (the daily note, with a field that adds a line), From your notes (open tasks made from notes), and Pinned notes as cards that say what they hold; then **All notes**.
- A standalone note opens as its own page at every width, with a reading column and, on wide screens, a margin: On this page, Connections, Version history, Info. Narrower, the same opens as a sheet. Open notes stay as tabs above the note. The docked note beside the list, and its width handle, go.
- One toolbar on the note page: the formatting row, always shown, with **Insert** at its end; the separate Insert bar and the Formatting toggle go there.
- The sidebar's Notes space lists Pinned, then Projects that hold notes (with counts; one opens the list with its chip), in place of Recent and the journal month.
- Every width opens Notes in the List (the home) unless the device kept another mode.
- Stream entries become cards with space between them; drawn formulas and code never scroll inside an entry; previews leave out formula and diagram source.
- The proposal is `web/src/proposals/notes-atlas.stories.tsx`.

## Capabilities

### Modified Capabilities

- `notes-page`: notes home, note page, one toolbar, previews, Stream cards; the docked note's width, the Insert bar and the journal month in the sidebar are removed.
- `standalone-notes`: a note is edited on its page at every width.
- `app-shell`: the Notes space lists Projects in place of Recent.

## Impact

- `web/src/app/notes/` (NotesPage, NotesHome, NoteEditor, NoteDetails, NotesSidebar, NotesStream, NoteRow, NoteTabs, DailyNote, noteCollections), `web/src/app/NotesEditor.tsx`, `web/src/app/EditorChrome.tsx`, `web/src/app/editor/InsertBar.tsx`, `web/src/lib/notePreview.ts`, styles, locales (two strings), stories, tests, `docs/`.
- No server, op schema or sync change; no new dependency.
