# Tasks

## 1. Markers around the caret

- [x] 1.1 Add `web/src/lib/editorMarkers.ts`: widget decorations for the strong, em, strike, code and link span under the selection head, and the heading level in the margin; editable views only. Verified by `web/src/lib/editorMarkers.test.ts` (markers at the span's edges, none outside, none in the serialised Markdown).
- [x] 1.2 Register it in `plugins()` and style `.md-marker` and `.md-marker--heading` in `web/src/index.css`, shown only while focused. Verified by `npm test` in `web/` and the editor story.

## 2. Input rules

- [x] 2.1 Chain `undoInputRule` before `deleteRef(-1)` on Backspace. Verified by a test in `web/src/lib/richtextEditor.test.ts`: `- ` then Backspace leaves a paragraph holding `- `, and `**note**` then Backspace leaves the typed text.
- [x] 2.2 Add `web/src/lib/editorTypography.ts`: quotes by app language, apostrophe, ellipsis and spaced em dash, refused in code. Verified by `web/src/lib/editorTypography.test.ts` (English, German, inline code, `--force`).

## 3. Paste, cursors, code

- [x] 3.1 Plain paste: `clipboardTextParser` reads `plain` and returns plain paragraphs. Verified by a test of the parser with `plain` true.
- [x] 3.2 Add `prosemirror-dropcursor` and `prosemirror-gapcursor` to `plugins()` and style them. Verified by a gap cursor test (ArrowUp from a leading table's first cell) and `npm run build`.
- [x] 3.3 Add `web/src/lib/editorHighlight.ts` (lowlight loaded lazily, grammars on demand, cache per node) and the four `--code-*` colours. Verified by `web/src/lib/editorHighlight.test.ts` (bash block gets keyword, string and comment classes; unknown language gets none) and `make bundle-budget`.

## 4. Typography

- [x] 4.1 Refine `.notes-editor` rules and add the note page's reading column in `web/src/index.css`. Verified by `make shots` at 1280 and 390 px in light and dark, before and after.

## 5. Finish

- [x] 5.1 `cd web && npm test && npm run build`, `make bundle-budget`.
- [x] 5.2 `make openspec-validate`; add `changelog.d/Added/notes-writing.md`; ROADMAP row under "Notes area"; `make docs`.
- [x] 5.3 `make check`.
