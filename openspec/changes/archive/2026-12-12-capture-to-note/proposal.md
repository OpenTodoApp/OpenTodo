# Proposal

## Why

A thought arrives anywhere, but a note can only be written on the Notes page. The palette's New note leaves the screen you were on; a shared page can only become a task; and the Stream's composer cannot take dictation, though quick add can.

## What Changes

- **New note from anywhere**: the palette's New note opens the Stream's composer in a dialog over the current screen; saving closes it, with the usual Undo. The screen underneath stays as it was.
- **Share as a note**: the capture screen (share sheet, bookmarklet, extension) offers **Task** or **Note**. As a note, the shared title becomes the note's title and the shared text and URL its text, in the picked project; no page is fetched. A share with files stays a task.
- **Dictation in the composer**: the composer gets quick add's microphone, through the same speech settings and service.

Out of scope: native quick actions and widgets (the native app plan).

Not **BREAKING**: no schema change, no new environment variable.

Advances the ROADMAP item "Notes area".

## Capabilities

### Modified Capabilities

- `notes-page`: "Writing in the Stream" gains dictation; new requirement "New note from anywhere".
- `share-capture`: new requirement "Capture as a note".

## Impact

- Web: `NotesStream.tsx` (composer), a new `NoteComposerDialog`, the palette, `ShareCapture.tsx`, locales.
- Docs: capture and notes help.
