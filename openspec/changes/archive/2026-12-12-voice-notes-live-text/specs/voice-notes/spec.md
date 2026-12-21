## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Words while recording
When dictation is on with "This browser" as the recogniser and the browser offers recognition, the recording sheet SHALL also run the browser's continuous recognition in dictation's language and show the words as they are heard, the part still changing in a muted tone, in a scroll area that the keyboard can reach. A pause of two seconds or more, or Pause, SHALL start a new paragraph. Done SHALL wait at most 1.5 seconds for the last words. A recognition error SHALL leave the recording going without words. With dictation off or the server's speech service chosen, no recognition SHALL run.

#### Scenario: Dictation off
- **WHEN** dictation is off and the user records a voice note
- **THEN** no speech recognition starts and the note holds the recording only
