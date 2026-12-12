## Why

People writing a shared note together talk about it somewhere else: a chat, a task comment, a line typed into the note itself. A remark belongs next to the words it is about, and should go away once it is settled.

## What Changes

- In a standalone note of a shared project, select some words and choose **Comment** (the button beside the selection, the touch toolbar's More menu, or Cmd/Ctrl+Alt+M). The words are marked in the text and the thread shows under the note.
- Everyone who can see the note, viewers included, can reply and resolve or reopen a thread. Resolved threads fold under **Resolved (n)** and their words are no longer marked.
- A passage is found again by its words and the text around them, so it survives edits around it; when its words are gone the thread stays in the list with its quote.
- Comments are the existing synced comment entity with three additive fields: `note_id` (instead of `task_id`), `anchor`, `resolved_at`.

## Capabilities

### New Capabilities
- `note-comments`: comments on passages of a standalone note.

### Modified Capabilities

## Impact

- Sync: `comment.note_id`, `comment.anchor` (content), `comment.resolved_at`; the comment rules place a note comment in its note's scope; purging a note purges them; sharing a project moves them with the note; they never enter the activity feed and mention nobody.
- Web: `lib/noteComments.ts`, `app/noteCommentsView.tsx` (editor chunk), `editorCommands` Comment, IndexedDB v37 (comments by note), CSS.
