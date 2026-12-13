## Why

A voice note should be one gesture away wherever a thought comes: in the Stream, on the Notes page, inside a note being written, and from a phone's home screen. A long recording also must not be lost when a tab closes or a phone stops the app.

## What Changes

- **New voice note** beside Save in the Stream composer, and `r` on the Notes page.
- **Recording** in a note's `/` menu: the sheet (titled Record) records, and the recording and its words go in at the caret of that note instead of a new note.
- The recording in progress is kept on the device second by second; the next recording sheet offers **Save it** or **Discard it** for one that was not saved.
- The installed app's icon offers **New voice note** (web app manifest shortcut `/notes?record=1`).
- A new guide page, Record voice notes, with a screenshot; the Stream page points to it.

Deferred: hold-to-record on the Stream microphone (a hold competes with dictation's tap; the separate button is clearer and reachable by keyboard).

## Capabilities

### New Capabilities

### Modified Capabilities
- `voice-notes`: more ways to start a recording; recovery of an interrupted one.

## Impact

- `web/src/lib/voice/draft.ts` (new, own IndexedDB database), `recorder.ts` (`onPiece`, `recordingFile`), `VoiceNoteDialog`, `voiceNote.ts` (target, launch), `NotesStream`, `NotesPage`, `NotesEditor`, `editorCommands`, `lib/shortcuts.ts`, `vite.config.ts` manifest.
- No server change, no new dependency.
