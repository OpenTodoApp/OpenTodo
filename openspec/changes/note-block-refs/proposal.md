# Proposal

## Why

A note often needs one line of another, not all of it: the decision in last week's meeting, the one open step of a checklist. Linking the whole note makes the reader hunt for it; embedding a section shows too much. pixari asked for this as the sixth note feature on 2026-12-18 ("Riferimenti a un blocco: collegare o incorporare un singolo paragrafo o una singola attività").

## What Changes

- The `[[` and `![[` pickers also list **Lines**: paragraphs and list or checklist items of other notes whose text holds every typed word (three letters or more). Choosing one links to that line, or shows it in place.
- The chosen line gets a short mark at its end, ` ^k3f9a2`: six letters and digits that stay with it when the text around it changes. The mark is written into that note as an ordinary edit. The editor hides it unless the caret is on its line; rendered Markdown never shows it.
- A link to a line reads as the note's title, a chevron and the line's first words. Opening it opens the note scrolled to the line, which is briefly highlighted.
- An embed of a line shows only that line, live, with the note's title above it, as section embeds do.
- The Markdown is `[Title#^k3f9a2](?note=<id>)` and `![Title#^k3f9a2](?note=<id>)`: the address keeps the link grammar, so older clients, the link index and the server read a link to the note.

## Capabilities

### Modified Capabilities

- `note-links`: new requirements "Linking one line of a note" and "A line's mark".

## Impact

- New `web/src/lib/blockRef.ts` (find, mark and read lines), `web/src/lib/editorBlockIds.ts` (the hidden mark and the line's anchor), `lib/noteSection.ts`, `lib/markdown.ts`, `lib/richtextEditor.ts`, `lib/linkPicker.ts`, `app/NotesEditor.tsx`, `app/EditorChrome.tsx`, `app/LinkOption.tsx`, `app/RefChip.tsx`, `app/editorRef.tsx`, `app/NoteEmbed.tsx`, `app/MarkdownView.tsx`, styles, locales, tests, `docs/`.
- No dependency, op, route or server change: the mark is text in the note and the reference is link formatting the document already holds.
