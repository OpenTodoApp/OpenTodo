# Proposal

## Why

Thinking out loud is the fastest way to capture a thought: on a walk, in the car, right after a meeting. OpenTodo can dictate a line into quick add or a note, but it throws the voice away, so a long spoken thought is either lost or reduced to whatever the recogniser heard. A recording kept in the note is a record the person can trust and go back to.

This is the first release of Voice notes (plan: notes round 2). It records and keeps the audio; later releases add the transcript (`voice-notes-live-text`), transcription with a model (`voice-notes-transcribe`), more ways to start (`voice-notes-capture`) and tidying (`voice-notes-tidy`).

## What Changes

- **New voice note** in the command palette, on every screen where notes are on: a sheet records from the microphone with a timer, a level meter, Pause, Done and Discard. A recording stops by itself at 60 minutes.
- **Done** creates a standalone note titled "Voice note" whose text holds the recording, stored as an ordinary attachment of the note in the same batch, so it syncs, counts against the quota and is encrypted for an encrypted account like any file. A toast offers **Open**.
- **Playing a recording**: wherever a note or comment embeds an audio attachment (`![…](attachment:<id>)`), it shows a player instead of an image: play and pause, a waveform drawn on the device that seeks by pointer and keyboard, the time and the speed (1×, 1.5×, 2×).

Not **BREAKING**: no op schema change, no new environment variable. An older client shows the embed as a missing image; plain-text readers see the Markdown image line naming the attachment.

## Capabilities

### New Capabilities

- `voice-notes`: recording a voice note and playing recordings embedded in notes.

## Impact

- Web: `lib/voice/recorder.ts`, `lib/embeds.ts` (audio embeds), `app/Markdown.tsx` (player), new `VoicePlayer.tsx`, `VoiceNoteDialog.tsx` and its store, the palette, locales, `index.css`.
- Docs: a help page for voice notes; changelog; ROADMAP.
