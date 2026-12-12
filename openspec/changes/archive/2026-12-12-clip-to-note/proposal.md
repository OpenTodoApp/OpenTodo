## Why

Reading on the web produces highlights worth keeping: a paragraph, a quote, a number. Today a shared page becomes a note whose text is the selection and a bare URL, and every further passage from the same page makes another note.

## What Changes

- A share captured as a note reads as a clip: the selected text as a Markdown quote, then a link to the page named after its title.
- When a live note already links to the same page, the capture screen offers **Add to <note>**, ticked: the new quote is added at the end of that note, so one page's highlights gather in one note.
- The browser extension gets **Clip to note in OpenTodo** on pages and selections: it opens the capture screen on Note (`/share?kind=note`). Extension 0.7.0.
- The share sheet and bookmarklet get the same note format through the capture screen.

## Capabilities

### New Capabilities

### Modified Capabilities
- `share-capture`: note format of a capture, joining the page's note, `kind=note`, the extension's Clip to note.

## Impact

- Web: `lib/clipNote.ts`, `lib/share.ts` (`kind`), `app/ShareCapture.tsx`. The addition to an existing note is a pending append (`appends.<id>`, docs/sync.md rule 5), folded by every device; no schema change.
- Extension: `background.js` menu entry, `share-url.js` `kind`, `_locales` `menuClip`, version 0.7.0.
