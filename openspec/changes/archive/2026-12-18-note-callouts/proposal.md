# Proposal

## Why

A note often has one line that must not be missed: a warning before a step, a tip, a decision. Today the only way to set it apart is a quote, which reads like someone else's words. Notes also cannot leave the app one at a time: printing prints the page behind the note, and there is no way to save one note as a file. pixari asked for notes that are "awesome"; this is the second of six note features chosen on 2026-12-18 (Poznote comparison).

## What Changes

- A quote whose first line starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` (the GitHub and Obsidian syntax) is drawn as a callout: a tinted box with an icon and the kind's name, the marker hidden. The text stays plain Markdown, so the API, the CLI, exports and other apps read it unchanged.
- In the editor the callout is drawn as the user writes; the marker shows only while the caret is in it. The slash menu offers **Callout**, **Tip** and **Warning**.
- The open note's menu gains **Print…** (only the note, as drawn, with its title; left out in the native shells, whose web views cannot print) and **Download as Markdown** (`<title>.md`: the title as a heading, then the note's text).

## Capabilities

### Modified Capabilities

- `rich-text-editing`: new requirements "Callouts" and "Callouts while writing".
- `standalone-notes`: new requirement "Printing and downloading a note".

## Impact

- `web/src/lib/callout.ts`, `web/src/lib/editorCallouts.ts` (decorations), `web/src/app/Callout.tsx`, `MarkdownView.tsx`, `editorCommands.ts`, `richtextMarkdown.ts` (the marker is not escaped), `web/src/app/notes/noteExport.ts`, `NoteRow.tsx`, `NoteEditor.tsx`, styles and print styles, locales, icons, tests, `docs/`.
- No dependency, op, route, setting or data change.
