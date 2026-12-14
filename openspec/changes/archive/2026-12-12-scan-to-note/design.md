## Context

Notes embed photos as attachments (the image node). The assistant reads photos with models that support them (`voice-ramble` D3, `images` in the status) and can append to a note (`append_to_note`).

## Goals / Non-Goals

**Goals:** a photo's words in the note, read on the device where possible, by the assistant where the person allows it.

**Non-Goals:** bundling an OCR engine (Tesseract is megabytes plus language data fetched from another host); native recognition in the iOS and Android shells (a later change); scanning into task notes.

## Decisions

### D1 On the device first
The browser's Shape Detection `TextDetector`, where present, reads the photo; its lines are ordered top to bottom, then left to right, and inserted as paragraphs under the photo, which replaces the empty line at the caret or follows the caret's block. One edit, so one Undo takes it back.

### D2 The assistant otherwise
Without a detector, when the assistant runs on the server, is enabled, available and consented, and its model reads photos, the photo (scaled and stripped of metadata as for the composer) goes with one turn asking for the text as Markdown and an `append_to_note` proposal, always reviewed. An append cannot overwrite edits made meanwhile. Without either, the photo stays and a notice says the assistant can read it.

## Risks / Trade-offs

- Few browsers ship `TextDetector` today → the assistant path covers the rest; the on-device path improves as browsers add it.
