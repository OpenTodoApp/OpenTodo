# Design

## Context

`NotesPage.tsx` owns the page's data:
- the entries of every source;
- the tokens in the search field and their filter;
- the search index and its ranking;
- pins;
- the docked note.

Its List and Graph modes share the header and the search field. A standalone note is created through `planNote` / `createNoteUndoable`, which make one batch through the op log, so it works offline and converges.

## Decisions

### D1. A third mode on the same page

The Stream is a mode of the page, like the Graph: `?view=stream` in the address, and the device's `opentodo.notes.view`. The page computes the mode in this order:
1. the address's;
2. the stored one;
3. the Stream below the desktop header width, the List above it.

The page now stores `list` explicitly, so a phone that chose the List keeps it. The router's `href` reads both flags; an explicit `graph: false` or `stream: false` means the List.

The switch shows three segments on a computer and, on a phone, one icon button that opens a radio menu (three icons do not fit the phone bar). `v` cycles through the modes.

### D2. The composer replaces New note

In the Stream the header leaves out New note. The composer is the page's one chrome row under the header, and `q` focuses it. It is a plain textarea: the Stream is for quick notes, and the rich editor opens with the note. It is not the editor because:
- the editor's lazy chunk would load on every visit;
- the editor's own `@` means a member.

The draft is a device string and is never synced.

### D3. Reading `#` and `@`

`noteCapture.readCapture` reads the tokens without the full quick-add parser: a note is words, not a schedule, so dates, priorities and durations are not read.
- `#name` uses `matchProject`, the same rule as quick add, over the projects the user may write in.
- `@name` uses `findLabel`.
- A token becomes a chip only when it names something that exists, so `@bob` (a person) and `# Heading` stay text.
- Dismissed tokens are kept by their text.
- Code spans and fences are skipped.

### D4. Entries

An entry is an `<li data-note-key>` whose open button (`data-note-open`) covers it. Its content has `pointer-events: none`, except links, Show more and the action buttons. As a result, the List's keyboard handler (`j`/`k`, Enter, `p`) works unchanged.

The text is the read-only Markdown renderer, cut at 8 × 24 px with `overflow: hidden`. Show more appears only when the drawn height exceeds that.

Entries are grouped by the local day of `created`, falling back to `updated`. While searching, the ranking is kept and there are no day bars.

### D5. Day bars

`ListGroupHeader` names the day as Today, Yesterday, or the date in the user's date format, with the day's whole count.

### D6. First line for untitled notes

`firstLineOf(text)` is a display rule only:
- it strips Markdown that starts a line, links, images and emphasis markers;
- it is cut at 80 characters;
- nothing is written.

It is used by `NoteRow`, the sidebar's `titleOf` and the palette.

## Interface budget

- Stream mode has one chrome row under the header, the composer, which takes the place of New note. The header keeps the switch and the menu.
- No new task property, sidebar destination or scroll region: entries scroll with the page.
- New shortcut: `notes.stream-save` (Ctrl/⌘+Enter, editor scope, typing, in the composer), the same keys as sending a comment, in a different field.

## Data model

None. A saved note is an ordinary new standalone note (`title` empty, `description`, `project_id`, `labels`) in one undoable batch.

## Size and memory

No dependency. `NotesStream.tsx` is part of the Notes route chunk, a few KB.
