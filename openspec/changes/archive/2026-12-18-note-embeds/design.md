# Design

## D1. An embed is a link with one more attribute

In the document an embed is the link formatting notes already use (`link {href: "?note=<id>"}`) with an `embed` attribute: the section's heading, or `''` for the whole note. In the editor it is the link node with `embed` set; the node view shows the note instead of the chip when the link is alone on its line. The Markdown projection writes such a line as `![Title](?note=<id>)` or `![Title#Heading](?note=<id>)`: the address stays the link grammar (note-links D1), so the link index, the Go scanner, older clients and the REST API keep reading it as a link to the note, with no change on the server. Parsing reads the section from the text after the label's last `#` when no space follows it (`C# notes` stays a title).

## D2. Sections by heading

A section runs from its heading to the next heading of the same or a higher level, outside fenced code. The embed shows the section without its heading (the header names it). A heading that no longer exists falls back to the whole note, and the next edit of the embedding note writes the plain title.

## D3. Bounded

The embed renders the note's Markdown with the app's renderer, inside a context that lists the notes it sits in: a note already in that list, or a third level, is shown as its header only. Reading uses the same resolution as links (local rows, missing, Trash and out of reach look the same), so an embed never shows more than its reader may open, offline and on encrypted accounts included.

## D4. Writing one

`![[` opens the `[[` picker with notes only. Choosing a note puts the embed on a line of its own (an empty line becomes it; otherwise the line splits at the caret) and the caret on the line after. **Embed note…** in the `/` menu types `![[`.
