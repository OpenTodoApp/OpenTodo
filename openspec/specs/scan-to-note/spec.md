# scan-to-note Specification

## Purpose
The words of a photographed page, receipt or whiteboard, put into a note beside the photo.

## Requirements

### Requirement: Scanning a photo into a note
A standalone note open for editing SHALL offer Scan text in the `/` menu and the touch toolbar's More menu. It SHALL let the user take or choose a photo, attach it to the note and place it at the caret (in place of an empty line, else after the caret's block). Task notes and read-only notes SHALL NOT offer it.

#### Scenario: Scan a receipt
- **WHEN** Ada chooses Scan text in the note "Painting receipts" and takes a photo of a receipt
- **THEN** the photo appears in the note where the caret was and is listed under its attachments

### Requirement: Text read on the device
When the browser offers text detection, the photo's text SHALL be read on the device and its lines placed under the photo as paragraphs, top to bottom and left to right, in the same edit; nothing SHALL be sent anywhere for it. When no text is found, the app SHALL say so.

#### Scenario: Lines under the photo
- **WHEN** the detector reads "Corner Hardware", "2 brushes 11.80" and "Total 15.20"
- **THEN** those three lines follow the photo in that order, and one Undo removes the photo and the lines

### Requirement: Text written down by the assistant
When the browser cannot detect text and the assistant runs on the server, enabled, available and consented, with a model that reads photos, Scan text SHALL send the photo, scaled and without metadata, in one assistant turn that proposes appending the text to the note; the proposal SHALL always be shown for review. Otherwise the photo SHALL stay in the note and a notice SHALL say that the assistant with a model that reads photos can get its text.

#### Scenario: Assistant
- **WHEN** Ada scans a page in a browser without text detection, with the assistant on
- **THEN** the assistant shows a proposal adding the page's text to the end of the note, and nothing is added before she applies it
