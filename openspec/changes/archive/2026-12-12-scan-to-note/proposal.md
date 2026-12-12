## Why

Much of what people want in their notes starts on paper: a receipt, a page, a whiteboard after a meeting. Today a photo can be embedded in a note, but its words stay locked in the picture: not searchable, not copyable.

## What Changes

- **Scan text** in a standalone note (the `/` menu, the touch toolbar's More menu): take or choose a photo; it goes into the note at the caret, followed by its text.
- The text is read on the device when the browser offers text detection; nothing leaves the device then.
- Otherwise, with the assistant on and a model that reads photos, one reviewed assistant turn writes the text down and proposes appending it to the note.
- Otherwise the photo stays and the app says how to get its text.

## Capabilities

### New Capabilities
- `scan-to-note`: putting a photo's text into a note.

### Modified Capabilities

## Impact

- Web: `app/noteScanCommand.ts` (editor command), lazy `app/notes/scanToNote.ts`, `AssistantPrefill.photos`. No server change, no new dependency: an OCR library is too large and would fetch language data from elsewhere.
