# Proposal

## Why

Notes are where people think, and the editor is most of what they see of a note. It already has the right core: ProseMirror merged through the op log, input rules, a slash menu, tables, images, an outline and a Markdown source mode. What it lacks is the finish of a writing tool people choose for its own sake:

- Formatting is all or nothing. Once `**bold**` becomes bold, its markers are gone; fixing a half-bold word means selecting and toggling, and there is no way to see what Markdown a phrase is made of without leaving for source mode.
- An input rule that fires by mistake (a `- ` that was meant as a dash, a `*` that was meant as a star) can only be undone with Undo, which people do not think of in the middle of a sentence.
- Text reads as typed: straight quotes, three dots, two hyphens. A note that is shared or published looks like a plain text file.
- Code blocks are one flat colour; a command or a config is harder to read than in any code host.
- Dragging an image or a block shows no place where it will land, and the caret cannot rest before a table or an image at the top of a note.
- The open note uses the same compact text as the task panel. A long note on its own page reads like a form field rather than a page.

## What Changes

- **Markdown markers around the caret.** When the caret is inside bold, italic, strikethrough, inline code or a link, that span's Markdown markers (`**`, `_`, `~~`, `` ` ``, `[` and `](address)`) appear in a muted tone around it, and disappear when the caret leaves. On a heading, its `#` markers appear in the margin of the caret's line. The markers are drawn, never stored: the note's text and its sync are unchanged.
- **Backspace undoes an input rule.** Backspace right after an input rule fired gives back exactly the characters that were typed.
- **Smart typography while typing.** Straight quotes become the curly quotes of the app's language, `...` becomes an ellipsis and ` -- ` becomes a spaced em dash. Never inside code, and Backspace gives the typed characters back.
- **Plain paste.** Cmd/Ctrl+Shift+V pastes the clipboard's text as plain lines, without reading it as Markdown.
- **Highlighted code.** A code block with a language shows syntax colours from four theme tokens. The grammars load only when a note has a code block in that language.
- **Placing things between blocks.** A drop line shows where a dragged image or block will land, and the caret can rest before or after a table, an image or a code block where no text line exists.
- **Readable notes.** One set of typographic rules for every place the editor appears (heading rhythm, list markers, quotes, inline code, links, caret and selection), and on a note's own page a larger body in a reading column.

Out of scope, for later changes of the same plan:
- the `@` menu with labels;
- a floating selection bar and a block handle;
- copy as both Markdown and rich text;
- a setting to turn the markers off;
- live task lines.

Changing the note's stored language or adding a language field is also out of scope: smart quotes follow the app's language.

No **BREAKING** change: no new environment variable, no op or schema change.

Advances the ROADMAP item "Notes area" (notes that are a pleasure to write).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `rich-text-editing`: new requirements for markers around the caret, undoing an input rule, smart typography, plain paste, highlighted code, drop and gap cursors, and note typography.

## Impact

- `web/src/lib/richtextEditor.ts` (the plugins and keys), new `web/src/lib/editorMarkers.ts`, `web/src/lib/editorTypography.ts`, `web/src/lib/editorHighlight.ts` (lazy), `web/src/app/NotesEditor.tsx` (plain paste), `web/src/index.css` (typography, markers, syntax tokens, cursors).
- Dependencies, all MIT or BSD-3 with no network calls, inside the editor's lazy chunk or loaded on demand:
  - `prosemirror-dropcursor`;
  - `prosemirror-gapcursor`;
  - `lowlight`, with `highlight.js` grammars loaded one at a time.
- `web/src/lib/shortcuts.ts`: one entry, `editor.plainPaste`, with its description translated in every catalog.
- No data, op, route or setting changes.
