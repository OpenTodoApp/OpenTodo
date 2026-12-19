# Design

## D1. Versions from the history the server keeps

`GET /api/v1/notes/{id}/history` already returns the note's change sets (decrypted on the device for encrypted accounts). They are merged into readable versions as the task History tab does (`toVersions`: one person, one device, five minutes). A version counts when it changed `description` or `notes_doc`; a document's text is its Markdown projection.

## D2. A line diff against now

The dialog compares the chosen version with the note's current text by lines (longest common subsequence after matching the common head and tail). Removed lines are `<del>`, added `<ins>`, each with a hidden word for screen readers.

## D3. Restore is an edit

Restoring writes the version's Markdown to the note's `description`; the device folds it into the document as any plain-text write. Nothing is rewritten in place, so the restore is undoable and appears as the newest version.
