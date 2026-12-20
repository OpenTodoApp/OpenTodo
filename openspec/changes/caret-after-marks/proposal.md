# Proposal

## Why

GitHub issue [#2914](https://github.com/OpenTodoApp/OpenTodo/issues/2914), on iOS: after making the last word of a note bold or italic, the caret shows as `**word|**` and there seems to be no way past the closing `**`, so everything typed next is bold. The end of a line has one caret position, and the Markdown markers around the caret are drawn as if the caret were always inside the span, even where typing is already plain (after a link, after Bold turned off, right after typing `**word**`).

## What Changes

- **The markers tell the truth at a span's edge.** At the start or end of a bold, italic, struck, code or linked span the caret is inside when what is typed there takes the formatting, and outside otherwise; the marker goes on the other side of the caret: `**word|**` types bold, `**word**|` types plain.
- **Stepping out at the end of a span.** The arrow key towards the end of the line (→, ← right to left) at the end of a span the caret types into steps out of it without moving the caret; the next press moves as usual.
- **The formatting row on the last word of a line.** Bold or Italic from the row on a selection that ends at the end of its line leaves the caret after the selection, outside the new formatting, so typing goes on plain. A selection that ends elsewhere keeps the row's current behaviour (the selection stays).

Out of scope: a native iOS or Android text editor (the editor is the web app's in every shell); keyboard shortcuts such as Ctrl+B keep the selection as before.

Roadmap: none; a fix to the shipped `notes-writing` markers.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `rich-text-editing`: "Markdown markers around the caret" (which side of the caret a marker is drawn on, and stepping out); a new requirement for the row on a line's last word.

## Impact

- `web/src/lib/editorMarkers.ts` (marker sides, `stepOutOfMarks`, `caretAfterMark`), `web/src/lib/richtextEditor.ts` (the step-out keymap before tables and the gap cursor), `web/src/app/EditorChrome.tsx` (the row), tests, `docs/note-markdown-source.md`, `docs/formatting-row.md`.
- No op, route, setting, string or dependency. Notes and their sync are unchanged: stored marks and the markers are never part of a note.
