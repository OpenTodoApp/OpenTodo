# Design

## Context

The editor (`web/src/lib/richtextEditor.ts`, mounted by `web/src/app/NotesEditor.tsx`) is ProseMirror with a diff-based Yjs binding to the note's `notes_doc`. It is lazy-loaded and shared by task notes, project notes, standalone notes, daily notes and the comment composer. It already has:

- input rules (`rules()`);
- Markdown reading of pasted plain text (`clipboardTextParser` → `markdownSlice`);
- a `code_block` node view with a Copy bar (`editorCode.tsx`).

Its styles are `.notes-editor` rules in `web/src/index.css`, and a standalone note's page is `[data-note-page]`.

## Goals / Non-Goals

Goals:
- See the Markdown of what is under the caret.
- Undo a rule with Backspace.
- Typographic text.
- Readable code.
- Clear drop and caret positions between blocks.
- A note page that reads like a page.

All of this without touching the stored document, the op log or typing latency.

Non-goals (later changes of the plan): the `@` labels menu, a selection bar, a block handle, rich copy, a setting for the markers, live task lines, collaborators' carets.

## Decisions

### D1. Markers are decorations, never text

A plugin (`editorMarkers.ts`) computes, from the selection's head, the extent of each inline mark (strong, em, strike, code, link) that covers it inside its textblock. It adds a widget decoration before and after each extent, with `side` set so the caret never lands inside a widget and `ignoreSelection`. On a heading that holds the head, it adds one widget at the line's start, which CSS places in the start margin.

Widgets are `contenteditable=false` spans with `user-select: none`, so copy and the DOM-to-document reading ignore them. They are shown only while the editor has focus (CSS on `.ProseMirror-focused`) and only in an editable view.

Rejected: real marker characters that turn into marks when the caret leaves (the Obsidian approach). It would write to the document and the op log on every caret move and break concurrent edits.

Rejected: editing through the markers. Deleting a drawn `**` to remove bold is a later step. Today Mod-b and source mode cover it.

### D2. Undo with Backspace is `undoInputRule`

`prosemirror-inputrules` records the last rule's transaction. `Backspace` is chained as `undoInputRule` first, then the existing `deleteRef(-1)`. The mark rules and the typography rules are ordinary `InputRule`s, so they are covered.

### D3. Smart typography as input rules, language from the app

`editorTypography.ts` builds rules for:
- opening and closing double and single quotes;
- the apostrophe;
- `...` → `…`;
- ` -- ` → ` — `.

They use `InputRule`'s `inCode: false` (the default) and a guard that refuses when the position carries the `code` mark. The quote pair comes from a small table keyed by the app's language (`i18n.language`, e.g. `de` „“ ‚‘, `fr` « » ‹ ›, `ja` 「」『』), with English curly quotes as the default.

Rules only fire on typed text, so paste and remote merges are untouched.

`--` alone is left as is, so command-line flags outside code survive.

### D4. Plain paste reads `plain` from ProseMirror

ProseMirror passes `plain = true` to `clipboardTextParser` when Shift is held during a paste, and it uses only the text when Shift is down. The parser returns paragraphs of plain text in that case, split on newlines with no Markdown reading, and `markdownSlice` otherwise.

### D5. Highlighting: lowlight, lazy, cached per node

`editorHighlight.ts` is a decoration plugin. For each `code_block` with a `lang`, it asks a loader for the grammar:
- the grammar map holds about 25 common languages and their aliases, each an explicit dynamic `import('highlight.js/lib/languages/<name>')`, so Vite emits one small chunk per grammar;
- `lowlight/lib/core` itself is dynamically imported on first use.

Until a grammar is loaded the block has no decorations. When it loads, the plugin dispatches a meta transaction that recomputes.

Decorations are cached in a `WeakMap` keyed by the immutable block node, so typing in one block re-highlights only that block. A transaction that does not change the doc maps the old set.

The colours come from four local custom properties on `.notes-editor`, so the design tokens are unchanged:
- `--code-keyword`, from the violet hue's text step;
- `--code-string`, from the green hue's text step;
- `--code-comment`, the muted text colour;
- `--code-name`, from the blue hue's text step.

Each hue's text step is already contrast-checked for light and dark. In high contrast, all four fall back to the default text colour.

### D6. Cursors: the ProseMirror plugins

`prosemirror-dropcursor`, set to a 2 px line in the accent, and `prosemirror-gapcursor`, with its CSS restyled from `hidden` to a short accent line, are added to `plugins()`.

### D7. Typography in CSS only

`.notes-editor` rules gain:
- heading margins with more space above than below;
- `text-wrap: balance` on headings and `pretty` on paragraphs;
- muted `::marker`;
- a quote with a 3 px rule in `--ot-line-strong` and the default text tone;
- inline code at 0.875em;
- link underline offset;
- `caret-color` in the accent;
- `::selection` on accent-soft.

`[data-note-page] .notes-editor` sets the body to 16/26 (17/26 on narrow screens), paragraphs 12 px apart, `max-inline-size: 42rem` and `hyphens: auto`. The page already sets `lang` on `<html>`.

## Interface budget

No new chrome row, task property, sidebar destination or scroll region. Cmd/Ctrl+Shift+V, the platform's own plain-paste key, is listed in the shortcut registry (`editor.plainPaste`) without a conflict, and Backspace keeps its meaning. The markers and the gap caret are inside the text, and the language label stays in the existing Copy bar.

## Data model

None. Smart typography writes ordinary text edits through the existing binding (offline at once, merged like any edit). Markers, highlighting and cursors are decorations.

## Size and memory

New dependencies:

| Dependency | Licence | Where it loads | Size (gzip) |
| --- | --- | --- | --- |
| `prosemirror-dropcursor` | MIT | editor chunk | about 1.5 KB |
| `prosemirror-gapcursor` | MIT | editor chunk | about 1.5 KB |
| `lowlight` core and `highlight.js` core | MIT and BSD-3 | its own chunk, loaded with the first code block that names a language | about 8 KB |
| each `highlight.js` grammar | BSD-3 | its own chunk, on demand | 1–5 KB |

The first load is unchanged. `make bundle-budget` reports it.

There is no server or image change beyond the embedded assets, which grow by the grammar chunks, under 150 KB in total. Runtime memory grows only by the grammars a note uses.

## Risks / Trade-offs

- Widgets shift text sideways as the caret enters a span (the live-Markdown feel). They are drawn at 0.8 em with tight letter spacing, so a line rarely rewraps.
- Smart quotes may surprise people who write code in plain paragraphs. Backspace gives the typed characters back at once, and a setting is a planned follow-up.
- highlight.js grammars are regex based: a very long block is highlighted once per change of that block. Blocks above 20,000 characters are not highlighted.
