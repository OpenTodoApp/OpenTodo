# Proposal

## Why

The notes can hold formulas, diagrams, callouts, other notes, tables, recordings, versions and a journal, but the open note shows none of it: everything sits behind "/" or a menu. pixari: "the UI now doesn't make anyone understand how powerful our notes are". From a second round of clickable prototypes pixari chose "D · Studio" on 2026-12-18, with the journal's month from "F · Binari".

## What Changes

- An Insert bar at the top of an editable standalone note names the blocks: Heading, Checklist, Callout, Formula, Diagram, Table, Note, Image, Recording, then More, which opens every block as a grid. Typing "/" still works.
- A Details panel beside the note (a sheet on a phone) gathers Outline, Links (to and from the note), Versions and Info (words, reading time, created), each tab with its count.
- The sidebar's Notes space shows the journal's month, days with a daily note marked; a day opens its note.
- The proposal is `web/src/proposals/notes-studio.stories.tsx`.

## Capabilities

### Modified Capabilities

- `notes-page`: Insert bar, Details panel, journal month in the Notes space.

## Impact

- `web/src/app/NotesEditor.tsx`, `web/src/app/editor/` (Insert bar, Insert dialog), `web/src/app/notes/` (NoteEditor, NoteDetails, NotesSidebar), styles, locales, stories, baselines, `docs/`.
