# Proposal

## Why

The notes screen reads like a form: a small title field, the text, then Project and Labels as large fields at the bottom. A list row shows a title only, so finding a note means opening it. Working across several notes means going back to the list each time. pixari asked to redesign the notes UI so it stays OpenTodo but is modern, usable and "awesome", and chose "A · Foglio" from three clickable prototypes on 2026-12-18.

## What Changes

- The list shows each note's title, when it changed, a two-line snippet and its project.
- The open note is a writing sheet: a large title, project and labels as chips under it with who edited it and when, the text at reading width, and Outline, Versions, Share and the note's menu as icons above.
- On a computer, notes left open stay as tabs over the sheet; Ctrl+K finds notes as well as tasks.
- On a phone, filter chips (All, Pinned, Journal, projects) sit over the list, and the note page shows the same chips under its title.
- The proposal is `web/src/proposals/notes-foglio.stories.tsx`; versions, tabs and the journal are built into this layout.

## Capabilities

### Modified Capabilities

- `notes-page`: the list row, the open note's layout, tabs (requirements added when built).

## Impact

- `web/src/app/notes/` (NotesPage, NoteRow, NoteEditor), phone notes screens, styles, locales, stories, baselines, `docs/`.
