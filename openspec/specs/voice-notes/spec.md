# voice-notes Specification

## Purpose
Notes spoken out loud: a recording kept in the note as an attachment and played in place, so a thought captured on the move is a record the person can go back to.

## Requirements

### Requirement: Recording a voice note
Where notes are on and the browser offers audio recording, the command palette SHALL offer "New voice note". It SHALL open a sheet that asks the browser for the microphone, records mono audio at about 32 kbit/s and shows the elapsed time, a live level meter, Pause (Resume while paused), Done and Discard. Enter or Cmd/Ctrl+Enter SHALL be Done; Esc SHALL be Discard, asking first once more than 10 seconds are recorded. A recording SHALL stop by itself at 60 minutes as if Done were chosen. The microphone SHALL be released when the sheet closes. When the browser refuses the microphone the sheet SHALL say so and record nothing.

#### Scenario: Record and keep
- **WHEN** the user picks New voice note, speaks for 20 seconds and presses Done
- **THEN** a note titled "Voice note" exists whose text embeds one audio attachment of about 20 seconds, and a toast offers Open

#### Scenario: Discard
- **WHEN** the user records 5 seconds and presses Esc
- **THEN** the sheet closes, no note or attachment exists and the microphone is released

#### Scenario: No microphone
- **WHEN** the browser denies the microphone
- **THEN** the sheet says the microphone is not available and offers only Close

### Requirement: The voice note and its file
Done SHALL write, in one batch, a standalone note and one attachment of that note holding the recording: the note's text SHALL be the line `![Voice note](attachment:<id>)` followed by the words heard while recording, one paragraph each, and its title SHALL be the first sentence of those words cut at a word within 60 characters, or "Voice note" without words. The attachment SHALL follow every rule of a note's attachments: the per-file limit and the quota are checked before anything is written, an encrypted account's file is encrypted on the device, and it uploads when the device is online. A recording over the per-file limit SHALL be refused with the limit named and the sheet kept open with the recording, so the user can Discard it.

#### Scenario: Offline
- **WHEN** the device is offline and the user records and presses Done
- **THEN** the note shows at once with the recording playable on this device, and the file uploads once online

#### Scenario: Plain-text reader
- **WHEN** the note is read through the API
- **THEN** its text is the Markdown image line naming the attachment

#### Scenario: Words become the title
- **WHEN** the words heard are "Ask the tiler about grout. Matte, not glossy."
- **THEN** the note's title is "Ask the tiler about grout" and its text is the recording line followed by the words

### Requirement: Playing a recording
Wherever a note, a task's notes or a comment embeds an attachment of audio type, it SHALL show a player in place of the image: Play/Pause, the waveform as a slider that seeks by click, drag, ← and → (5 seconds), Home and End, the position and duration as `m:ss / m:ss`, and a speed control cycling 1×, 1.5× and 2× remembered on the device. The waveform SHALL be computed on the device from the file; a file the browser cannot decode SHALL still play without the waveform, and a file it cannot play SHALL say so. An encrypted recording SHALL be decrypted on the device as an encrypted image is.

#### Scenario: Seek by keyboard
- **WHEN** the user focuses the waveform of a 3-minute recording at 1:00 and presses → twice
- **THEN** playback position is 1:10 and the slider announces "1:10 of 3:00"

#### Scenario: Speed is kept
- **WHEN** the user sets 1.5× on one recording and opens another note with a recording
- **THEN** the second player starts at 1.5×

### Requirement: Words while recording
When dictation is on with "This browser" as the recogniser and the browser offers recognition, the recording sheet SHALL also run the browser's continuous recognition in dictation's language and show the words as they are heard, the part still changing in a muted tone, in a scroll area that the keyboard can reach. A pause of two seconds or more, or Pause, SHALL start a new paragraph. Done SHALL wait at most 1.5 seconds for the last words. A recognition error SHALL leave the recording going without words. With dictation off or the server's speech service chosen, no recognition SHALL run.

#### Scenario: Dictation off
- **WHEN** dictation is off and the user records a voice note
- **THEN** no speech recognition starts and the note holds the recording only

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

### Requirement: Ways to start a recording
Where the browser can record, a voice note SHALL also start from the Stream composer (New voice note beside Save), from `r` on the Notes page, and from the installed web app's icon shortcut. Record in the `/` menu of a note the user can edit SHALL open the sheet titled Record; Done SHALL attach the recording to that note and insert it, followed by the words heard, at the selection in one change, without making a new note.

#### Scenario: Record inside a note
- **WHEN** the user writing a note types `/`, chooses Recording, speaks and presses Done
- **THEN** the recording and its words appear at the caret of that note and no new note is made

#### Scenario: Home screen shortcut
- **WHEN** the app opens with `?record=1`
- **THEN** the recording sheet opens and the parameter is removed from the address

### Requirement: Interrupted recordings
While recording, the device SHALL keep what was recorded so far on the device only, and SHALL clear it on Done and Discard. When the sheet opens and an earlier recording was not saved, it SHALL first offer it with its start time and length: Save it SHALL make a voice note of it, Discard it SHALL drop it, and a new recording SHALL start after either.

#### Scenario: Tab closed while recording
- **WHEN** the user records for two minutes, the tab closes, and later they open New voice note
- **THEN** the sheet offers the two-minute recording, and Save it makes a voice note of it

### Requirement: Tidy the words
In a standalone note the user can edit, where the server assistant is enabled, available and consented to and does not run on the device, a recording's player SHALL offer Tidy the words. It SHALL send one assistant turn about that note asking to fix punctuation and capitals, drop filler words, repetitions and false starts, and make paragraphs, keeping every fact, the language and each recording line in place, and SHALL show the proposed change for review before anything changes.

#### Scenario: Reviewed before applied
- **WHEN** the user chooses Tidy the words on a voice note
- **THEN** the assistant proposes the tidied text, and the note changes only when the user applies the proposal

#### Scenario: No assistant
- **WHEN** the assistant is off or not consented to
- **THEN** the player offers no Tidy the words
