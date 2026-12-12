## ADDED Requirements

### Requirement: Writing down a saved recording
A recording in a note the user can edit SHALL offer Transcribe when the user can have it written down: with their own OpenAI or Gemini key while the owner allows member keys, or through the server's speech service. Transcribe SHALL open a sheet that names where the audio goes (the provider with the user's own key, or the speech service's host) before anything is sent, and SHALL let the user choose when both ways exist. The device SHALL send the recording in pieces of at most 55 seconds of 16 kHz mono WAV through the transcription route, one after the other, showing progress, and SHALL wait and retry a piece the per-minute limit refused. The words of each piece SHALL be one paragraph; Add to note SHALL insert them right after the recording. An Anthropic key SHALL NOT offer Transcribe.

#### Scenario: Own key
- **WHEN** the owner allows member keys, a member stored an OpenAI key, and they choose Transcribe on a recording and confirm
- **THEN** each piece goes to OpenAI with the member's key, and Add to note puts the words below the recording

#### Scenario: Nothing sent before confirming
- **WHEN** the user opens the Transcribe sheet and then cancels
- **THEN** no audio leaves the device

#### Scenario: No way to write it down
- **WHEN** the server has no speech service and the user has no own OpenAI or Gemini key in use
- **THEN** the player offers no Transcribe

#### Scenario: Read-only note
- **WHEN** the user can read the note but not edit it
- **THEN** the player offers no Transcribe

### Requirement: Transcription with the user's own key
`POST /api/v1/voice/transcribe?via=own` SHALL write the audio down with the caller's own key only, never the operator's, and only while the owner allows member keys: the caller's chosen provider when it is OpenAI or Gemini with a key, otherwise OpenAI, then Gemini. Without one it SHALL answer `409 own_key_missing`. Gemini SHALL take WAV only. The audio, the text and the key SHALL NOT be stored or logged. `GET /api/v1/me` SHALL name that provider as `speech.own`.

#### Scenario: Member keys off
- **WHEN** the owner turns member keys off and a member with a stored key sends `?via=own`
- **THEN** the answer is `409 own_key_missing` and nothing is sent to a provider
