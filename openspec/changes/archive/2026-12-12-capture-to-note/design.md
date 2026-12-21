# Design

## D1. One composer

The dialog renders the Stream's `StreamComposer` as it is (the same `#project` and `@label` reading, the same draft), so a thought half-written in the dialog is there in the Stream too. A `saved` callback closes the dialog. The note goes where the composer read it; without a `#project` it has no project. The dialog is a lazy chunk opened through a small store, mounted once by the shell, so the first load carries only the store.

## D2. The palette

"New note" runs `openNoteComposer()` instead of navigating to `/notes?new=1`. On the Notes page in Stream mode it focuses the page's own composer instead (no dialog over the same field).

## D3. Share as a note

A two-choice control at the top of the capture screen: Task (default) and Note. Note swaps the quick-add title for a plain title field (a note's title has no task grammar) and saves `createNoteUndoable({ title, description, project_id })` with the description as shown (the shared text, then the URL). Shares with files keep Task only: notes take attachments through the editor, and moving the hand-over files into a note is left for later. The choice is remembered on the device for the next share.

## D4. Dictation

`useDictation` with the composer's text as its field; the microphone sits in the composer's tool row (shown while the field has focus or text), only where quick add shows it (`voice.enabled`). Dictated text goes in at the caret, line breaks kept, since a note is not one line.
