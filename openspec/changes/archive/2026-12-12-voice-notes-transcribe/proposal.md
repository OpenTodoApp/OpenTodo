## Why

The browser writes words down only while it listens; a saved recording, one made with live text off or on a browser without recognition, stays audio only. People who gave OpenTodo an OpenAI or Gemini key, or whose server has a speech service, should be able to turn a recording into text when they ask.

## What Changes

- The recording's player in an editable note gets **Transcribe** when the user can have it written down: with their own OpenAI or Gemini key (only while the owner allows member keys) or the server's speech service.
- A sheet names where the audio goes before anything is sent, lets the user pick when both ways exist, shows progress part by part, then shows the words; **Add to note** puts them below the recording, one paragraph per part.
- The device decodes the recording and sends it in pieces of at most 55 seconds of 16 kHz mono WAV through the existing `POST /api/v1/voice/transcribe`; `?via=own` uses the user's own key. A rate-limited piece waits and retries.
- `GET /api/v1/me` `speech` gains `own` (`openai` or `gemini`). New error code `own_key_missing`.
- Anthropic has no audio input, so an Anthropic key does not offer Transcribe.

Deferred: per-paragraph times and follow-along while playing; replacing words already in the note.

## Capabilities

### New Capabilities

### Modified Capabilities
- `voice-notes`: writing down a saved recording.

## Impact

- `internal/assistant/transcribe.go`, `internal/httpapi/speech`, `/me`, `docs/api.md`, OpenAPI.
- `web/src/lib/voice/transcribeFile.ts`, `web/src/app/notes/TranscribeDialog.tsx` (lazy), `VoicePlayer`, `editorImage`.
- No new dependency; no new op field.
