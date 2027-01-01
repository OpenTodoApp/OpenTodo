## Context

People are personal entities synced through the op log; their text fields are content, encrypted on the device for an account with end-to-end encryption. Account avatars are files served by a route, which suits a picture every member sees but not one only its owner may ever read.

## Decisions

### D1 The pictures are two content fields of the person

`person.photo` and `person.cover` hold "" or a data URL of a JPEG or WebP picture, of a new kind `person_picture`: at most `MaxPersonPicture` (64 KiB) as written, data URL or ciphertext, and nothing else (no SVG, no address, so a picture can never call out or carry script). As content they are sealed like a person's name for an encrypted account, sync to the user's own devices only, converge per field by last-writer-wins, and are in the JSON export and the backup with no new code. Files beside the person (as attachments) were the alternative: a route, encryption of files, a rekey path and an export path more, for pictures that are small once shrunk.

### D2 The device shrinks a picture

Before it is written the picture is drawn on a canvas: the photo as a centred square of at most 320 px, the cover at most 1080 × 360 px, cropped to 3:1 from the centre; WebP where the browser encodes it, else JPEG, lowering the quality and then the size until it is under 44 KiB, so that its ciphertext (about 4/3 of it) stays under the server's 64 KiB for one op value. The redrawing loads lazily, only when a picture is chosen. EXIF and every other piece of metadata are gone, since only pixels are drawn.

### D3 Where they are changed and shown

The maintainer chose variant A of the proposal stories (Proposals/person-pictures): two rows, Photo and Top picture, at the top of the form that edits a person (side panel, phone sheet, New person), each with a small preview, Change (or Add) and Remove. B (one photo, blurred on top) and C (camera buttons on the page) were not chosen. The photo goes in `PersonFace`, so every place that draws a person's face shows it; the cover replaces the coloured band on the person's page, which is taller with one. Patterns: the avatar of design-patterns.md, settings-style rows; no new chrome on the page.

Interface budget: no row of chrome above a list is added, no task property, sidebar destination, scroll region or shortcut.

### D4 Merging keeps a picture

Merging two people keeps the kept person's photo and cover, else the other's.

### D5 AI apps get no pictures

The MCP and assistant people tools build their own output and leave both fields out; a test keeps it so.

## Risks

- Large people lists with many covers make the first sync of a new device heavier (at most 44 KiB a picture). Covers are expected on few people.
- The data URL is decoded by the browser only as an image; the server never decodes it.

## Effect on size

No dependency. The first load grows 0.6 KB (the face's picture rule and the two form rows; budget 611 → 612 KB); the redrawing is a lazy chunk.
