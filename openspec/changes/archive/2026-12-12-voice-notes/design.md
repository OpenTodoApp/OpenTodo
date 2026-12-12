# Design

## D1 Recording

`lib/voice/recorder.ts` wraps `getUserMedia({audio: {channelCount: 1, echoCancellation: true, noiseSuppression: true}})` and a `MediaRecorder` at 32 kbit/s. The type is the first the browser supports of `audio/webm;codecs=opus`, `audio/ogg;codecs=opus` and `audio/mp4`. About 14 MB per hour, so the default 25 MB file limit holds a full 60-minute recording. An `AnalyserNode` gives the level (RMS, every animation frame) for the meter. Pause and resume map to the recorder's own. At 60:00 the recorder stops as if Done was pressed. The microphone is released on Done, Discard and when the sheet unmounts.

The microphone permission is asked on the first recording only, by the browser; nothing is asked before.

## D2 The note

Done plans the note (`planNote`) and its file (`planFiles(noteParent(id), [file])`) and writes them in one batch through `commitFiles`, the note first. The note's text is one line, `![Voice note](attachment:<id>)`, which the editor already reads as an embed of that attachment (`image` node) and every plain-text reader sees as a line naming the file. The title is "Voice note"; the transcript release replaces it with the first sentence. Projects and labels are not asked for; the note lands where a new note lands.

No new node type: the embed is the same, and what it shows depends on the attachment's type (D3). This keeps the op schema and the plain-text projection unchanged.

## D3 Playing

`embeddable()` in `lib/embeds.ts` accepts audio attachments as well as images and the ready state carries the type. `EmbeddedImage` renders the player for audio. The player is a lazy chunk (`VoicePlayer.tsx`), so the entry bundle does not grow.

The player decodes the file once with `decodeAudioData` to get the duration (MediaRecorder's WebM has none in its header) and 64 peak bars. A file the browser cannot decode still plays, without bars, with the duration from the element once known. Controls:

- Play/Pause: an `IconButton`, Space and Enter.
- The waveform is a slider (`role="slider"`, value in seconds, `aria-valuetext` "1:12 of 3:42"): a click or drag seeks, ← and → move 5 s, Home and End.
- The time, `0:12 / 3:42`, tabular figures.
- Speed: a small button cycling 1×, 1.5×, 2×, kept per device.

## D4 Where it starts

The palette command `new:voice-note`, gated by the `notes` feature and by the browser offering `MediaRecorder` and `getUserMedia`. The sheet is a lazy `Dialog` hosted by the existing note composer host in the Shell, with its own small store (`app/notes/voiceNote.ts`). A key of its own and the Stream's microphone come with `voice-notes-capture`.

## Risks

- Safari records `audio/mp4`; Chrome and Firefox WebM or Ogg Opus. Each plays where it was made; a WebM recording does not play in an older Safari. The player says "This browser cannot play this recording" when the element reports an error.
- A long recording is held in memory until Done: 14 MB at most. Keeping chunks across a crash comes with `voice-notes-capture`.
