## Why

Words written down as spoken carry filler, false starts and run-on sentences. With the assistant on, a voice note should become readable in one step, without losing what was said.

## What Changes

- **Tidy the words** on the recording's player in an editable standalone note, where the server assistant can run (enabled, available, consented, not on the device).
- It sends one reviewed turn about the note (the notes-assistant pattern): fix punctuation and capitals, drop fillers, repetitions and false starts, join broken sentences, paragraphs where the topic changes; keep every fact, the wording where clear, the language and each recording line. The answer is a change set shown for review.

## Capabilities

### New Capabilities

### Modified Capabilities
- `voice-notes`: tidying the words with the assistant.

## Impact

- `web/src/app/notes/noteAssistant.ts` (prompt, `tidyVoiceNote`), `VoicePlayer`, `Markdown` `EmbeddedImage`, `editorImage`. No server change.
