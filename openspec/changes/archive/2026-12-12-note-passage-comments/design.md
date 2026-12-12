## Context

Task comments are a synced entity with authorship rules (viewers may comment, only the author edits, the author, admins and the owner delete) and a rate limit. Standalone notes already take attachments with a `note_id` in place of `task_id` (note-attachments).

## Decisions

### D1 The comment entity, on a note
A passage comment is a `comment` with `note_id` set and `task_id` empty: one parent, fixed at creation, as for note attachments. It lives in the note's scope, so every rule of comments applies unchanged (authorship, deletion, reactions, the creation limit). Sharing the note's project moves its comments with it; purging the note purges them. A new entity would have repeated all of that.

### D2 Where
Only standalone notes in a project with more than one member: a personal note has nobody to answer, and its words in an encrypted account would only add sealed rows. A thread starts from a selection in the editor: the Comment button beside it (a fine pointer), the touch toolbar's More menu, or Cmd/Ctrl+Alt+M.

### D3 The passage
The thread's first comment keeps `anchor`: JSON `{quote, before, after}`, the selected words (at most 500 characters) and up to 24 characters either side, as content (encrypted where content is). It is found again by the words, preferring the occurrence whose surroundings match; when the words are gone the thread keeps its quote and nothing is marked. Open threads are marked in the text in amber; a click on a mark shows its thread, a click on a quote selects its words. `resolved_at` on the first comment resolves the thread for everyone; anyone who sees the comment may set or clear it.

### D4 No mentions yet
A note comment's mentions stay empty and nobody is notified; the people in a note see new comments as they sync. Mentions need a note link in every notification channel and come later.

### D5 Not in the activity feed
The project activity lists tasks and their comments. Note comments, and the new fields, are left out by the shared activity rule (client and server alike).
