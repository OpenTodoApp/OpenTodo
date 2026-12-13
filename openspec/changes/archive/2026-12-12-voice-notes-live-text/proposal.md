# Proposal

## Why

A recording is a record, but it cannot be skimmed or searched. The words the person said should be in the note as text, so search, Resurface, Nearby and Make task work on a voice note like on any other, and so voice notes are told apart by a real title instead of "Voice note".

## What Changes

- **Words while recording**: when dictation is on with "This browser" (Settings, Capture), the recording sheet also runs the browser's continuous recognition and shows the words as they are heard, the part still changing in the muted tone.
- **Into the note**: Done writes the words after the recording, one paragraph per pause of two seconds or more and after each Pause, and the title becomes the first sentence (cut at a word within 60 characters). Without words the title stays "Voice note".
- With dictation off, or with the server's speech service chosen, the sheet records as before; transcribing a stored recording comes with `voice-notes-transcribe`.

Not in this change: per-paragraph times and following along while playing. They need the time of each line stored in the note's document, which the plain-text projection cannot carry; they are left for a later change.

Not **BREAKING**.

## Capabilities

### Modified Capabilities

- `voice-notes`: "The voice note and its file" takes the words and the title; new requirement "Words while recording".

## Impact

- Web: `lib/voice/liveText.ts`, `VoiceNoteDialog.tsx`, locales, `index.css`. Reuses the continuous recognition of the assistant's long dictation (`startLongRecognition`).
- Docs: the voice notes section of the Stream guide.
