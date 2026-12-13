## Context

`POST /api/v1/voice/transcribe` already takes one phrase (60 s, 5 MB, 30 a minute) to the owner's OpenAI-compatible service. Members may store their own OpenAI or Gemini key when the owner allows member keys (`assistant.allow_member_keys`).

## Decisions

### D1 Pieces on the device
The device decodes the recording with `OfflineAudioContext`, resamples to 16 kHz mono and sends 55-second WAV pieces one after the other. WAV is the one format every target accepts (Gemini takes WAV or MP3 only), 55 s of it is about 1.8 MB, and the route's limits stay as they are. A 60-minute recording is 66 pieces, so a `rate_limited` answer waits 20 s and retries, at most five times per piece.

### D2 Own key on the server
`?via=own` sends the piece with the caller's own key, never the operator's, and only while the owner allows member keys: the member's chosen provider when it is OpenAI or Gemini and its key is set, otherwise OpenAI, then Gemini. OpenAI uses `/audio/transcriptions` with `whisper-1`; Gemini uses its OpenAI-compatible chat completions with an `input_audio` part and a prompt asking for the words only, on the member's chosen Gemini model or `gemini-2.5-flash`. Both go through the assistant's fixed client for the built-in hosts. Audio and text stay in memory; the key and the audio are never logged.

### D3 Paragraphs
Each piece's words are one paragraph. Simple and predictable; tidying is the next change (voice-notes-tidy).

### D4 The sheet
Transcribe is offered only in an editable note and only when a way exists. The sheet always names the destination (provider with your own key, or the service's host) before sending, as dictation's recogniser statement does; nothing leaves the device until Transcribe. Add to note inserts the paragraphs right after the recording, through the editor, so it syncs like typing and undoes with one Undo.

## Risks

- Very long recordings take minutes; the sheet shows progress and Cancel stops after the current piece.
- Decoding a one-hour recording holds about 230 MB of samples at the original rate briefly; resampling happens at once to 16 kHz (about 230 MB → 115 MB as float32). Acceptable for a request the user starts; documented.
