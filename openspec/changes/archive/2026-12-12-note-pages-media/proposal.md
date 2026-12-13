## Why

A voice note published as a note page shows its words but not the recording: the guest gets a download link instead of the voice, which is often the point (directions, a message to the babysitter).

## What Changes

- A note page plays an embedded recording in place with the browser's own player; it loads only when played. A download is still available through `?download=1`.
- The API marks a page's files `audio` and serves audio types inline.
- Encrypted note pages still leave recordings out, as they leave out images.

## Capabilities

### New Capabilities

### Modified Capabilities
- `note-pages`: what a note page shows (audio), the note page (players).

## Impact

- Server: `internal/httpapi/notepages.go` (`pageAudio`). Web: `page/NotePageScreen.tsx`, `NotePageContent.files[].audio`. Docs: `docs/note-pages.md`.
