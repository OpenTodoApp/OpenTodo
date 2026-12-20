# Proposal

## Why

A note often repeats part of another: this week's review quotes the kitchen budget, a meeting note needs the checklist kept in a project note. Copying goes stale the day the original changes; a link makes the reader leave the page. Obsidian and Poznote show a note, or one of its sections, inside another with `![[Note]]` and `![[Note#Heading]]`. pixari asked for notes that are "awesome"; this is the third of six note features chosen on 2026-12-18.

## What Changes

- Typing `![[` in a note opens the link picker over notes; the chosen note is shown in place, read-only and live, on a line of its own. **Embed note…** in the `/` menu does the same.
- The embed reads the note's current text from the device. A menu on its header shows the whole note or one of its headings' sections.
- The Markdown is `![Title](?note=<id>)` for a whole note and `![Title#Heading](?note=<id>)` for a section, alone on a line. Older clients and plain-text readers see a link to the note; Linked references list the embedding note.
- A note that is missing, in the Trash or out of reach reads as its label in the muted tone, as a link does. An embed inside an embed goes one level deep, and a note never shows itself inside itself.

## Capabilities

### Modified Capabilities

- `note-links`: new requirements "Showing a note in place" and "Embeds stay bounded".

## Impact

- `web/src/lib/markdown.ts` and `richtextMarkdown.ts` (the embed line), `richtext.ts` (the link mark's `embed` attribute, kept by merges), `richtextEditor.ts` (the link node's `embed`), `editorSuggest.ts` (`![[`), `app/NoteEmbed.tsx` (lazy), `app/editorRef.tsx`, `app/Markdown.tsx`, `MarkdownView.tsx`, `NotesEditor.tsx`, `editorCommands.ts`, `lib/noteSection.ts`, styles, locales, tests, `docs/`.
- No dependency, op, route or server change: the embed is link formatting inside the note's existing document and Markdown.
