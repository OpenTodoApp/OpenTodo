## Why

Notes in a shared project already merge everyone's edits, but nobody can see that someone else is writing in the same note right now, or where. Two people end up typing over the same paragraph. Seeing the others is the first step of writing together.

## What Changes

- While a note in a shared project is open, the editor shows who else has it open: their avatars above the note, and each one's caret as a thin line in their colour with their name.
- A device says where its caret is when it moves (at most five times a second) and every 15 seconds; the server keeps this in memory only and tells the others through the live-update stream. A device that goes quiet for 40 seconds leaves.
- New routes `PUT` and `DELETE /api/v1/notes/{id}/presence`; a live-update event `presence`.
- Personal notes never take part: they have nobody else, and an encrypted account seals them.

## Capabilities

### New Capabilities
- `notes-presence`: who else is in a note and where their caret is.

### Modified Capabilities

## Impact

- Server: `internal/httpapi/presence.go` (new), `events.go`, `internal/sync/notifier.go` (presence fan-out), OpenAPI, API docs, no new error code (`limit_reached`).
- Web: `lib/notePresence.ts`, `app/notePresenceView.tsx` (in the editor's lazy chunk), `lib/sync.ts` relays the event to every tab, `NotesEditor`, CSS for remote carets.
- No op, no schema change, nothing stored.
