# Design

## D1 When words are written down

Only where dictation already runs with this browser's recogniser (`voice.enabled`, recognizer `browser`, the engine present). The person accepted the browser's privacy statement when turning dictation on, so the sheet asks nothing new. The language is dictation's (the override, else the first quick-add language). On-device recognition is requested where the browser offers it, as for dictation.

Recognition runs beside the recorder on the same microphone (`startLongRecognition`, which restarts the engine when it ends a segment). Pause stops it and Resume starts a new session. Errors are quiet: the recording goes on without words.

## D2 Paragraphs and title

`createParagraphs()` receives the settled text with the recording time. When the text grows after a gap of 2 s or more since it last grew, or after Pause, the new words open a paragraph. `titleFrom()` takes the first sentence (ending in `.`, `!`, `?` or `…`), drops a final full stop, and cuts at a word within 60 characters with `…`.

Done stops recognition and waits up to 1.5 s for its last words before writing, so the end of the last sentence is not lost.

## D3 The sheet

The words appear under the status line in a scroll area of at most 10 rem (`role="log"`, focusable so a keyboard can scroll it). The status line no longer says "Recording": the running timer says it.
