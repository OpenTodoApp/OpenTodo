## Decisions

### D1 Record into a note
The sheet's store carries an optional target. Record in the `/` menu of an editable note (task notes and standalone notes alike, wherever images can be embedded) opens the sheet with a target that attaches the file to that note and inserts the recording node and the words heard at the selection in one transaction, so one Undo takes both. Without a target, Done makes a new note as before.

### D2 The Stream and the key
The Stream composer row gets a New voice note button beside dictation's microphone, with the tooltip naming `r`, the Notes page key. Both appear only where the browser can record.

### D3 Interrupted recordings
Each one-second piece MediaRecorder hands over is appended to a small IndexedDB database of its own (`opentodo-voice-draft`), apart from the app's database so no schema version changes. Done and Discard clear it. When the sheet opens and a draft exists, it offers the draft (its start time and length) before recording: Save it makes a voice note from it, Discard it drops it; either way a new recording then starts. WebM and MP4 pieces concatenated from the start play as one file. The draft is on the device only, unencrypted like the Stream's text draft, and gone once the user chooses.

### D4 Phone shortcut
The web app manifest gets `shortcuts` with New voice note at `/notes?record=1`; the shell opens the sheet and drops the parameter. The native apps' own shortcuts are a later change (notes-on-the-go).
