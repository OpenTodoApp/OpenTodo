# Proposal

## Why

The Notes page is built for finding notes: one-line rows, a search field, a graph. It is not built for writing many short notes quickly and reading them back. Capturing a thought takes New note, a title, a body and a way back. A note's text is hidden behind its title.

People who keep a stream of short notes — ideas, a log of the day, things overheard — need three things:
- a field that is always there;
- a place and a label set while typing;
- the notes shown as text, by day.

## What Changes

- **A third view, the Stream**, beside List and Graph. It is the default on phones; computers keep the List until the person switches. It is at `/notes?view=stream`, and the device remembers it like the Graph. `v` moves through List, Stream, Graph.
- **A composer at the top of the Stream.** It reads `#project` and `@label` as quick add does, only for existing projects and labels. Cmd/Ctrl+Enter saves an untitled note, keeps the field for the next thought and shows an Undo toast. Esc keeps the draft on the device.
- **Entries by day.** Each entry shows the text (8 lines, then Show more), the time, the project, the labels, Pin and the note's menu, and opens the note as a row does.
- **Untitled notes go by their first line** in the List, the sidebar's Notes space and the palette.

Out of scope, for later changes of the plan:
- Make task, which keeps the note (`note-tasks`);
- ticking checklists on an entry, image thumbnails, the task count;
- the phone composer as a sheet with the microphone (the floating + still starts a blank note);
- Shelve and Resurface.

No **BREAKING** change: no environment variable, op or schema change.

Advances the ROADMAP item "Notes area".

## Capabilities

### Modified Capabilities

- `notes-page`:
  - "List or Graph" becomes "List, Stream or Graph";
  - new requirements "The Stream", "Writing in the Stream" and "Untitled notes go by their first line".
- `app-shell`: the Notes space's note rows show the first line of an untitled note.

## Impact

- New:
  - `web/src/app/notes/NotesStream.tsx`, for the composer, the entries and the day bars;
  - `web/src/lib/noteCapture.ts`, for reading the tokens and the first line.
- Changed:
  - `NotesPage.tsx`, for the mode, the switch and the stream;
  - `router.ts`, for `?view=stream`;
  - `NoteRow.tsx`, `NotesSidebar.tsx` and `palette/notesSection.tsx`, for the first line;
  - `shortcuts.ts`, for `notes.stream-save` and the `v` description.
- Strings: "Stream", two key descriptions and one `when`, translated in every catalog. "Show as list" and "Show as graph" are no longer used and are removed.
- No dependency.
