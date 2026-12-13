## Context

Notes are ProseMirror documents synced as Yjs updates through the op log, so every device converges but not instantly. The live-update stream (`/api/v1/sync/events`, one per user, opened by the leader tab) already wakes devices.

## Decisions

### D1 Only shared projects
Presence runs only for a note in a project with more than one member. A personal note has nobody else to show, and in an encrypted account its text is sealed, so sending caret context for it would leak words. Read-only views and task notes do not join.

### D2 In memory, through the live stream
`PUT /api/v1/notes/{id}/presence` with `{client, state}` says "this editor is here"; the answer lists the others. The server keeps entries in memory per note (TTL 40 s, state at most 1 KB, at most 24 editors, 600 calls a minute per user) and sends a `presence` event `{note, clients}` to every other person who can see the note, through the per-user notifier. `DELETE` leaves. Nothing is stored, logged or audited, and a restart forgets everything, which the next heartbeat repairs. The leader tab receives the event and relays it to the other tabs over the BroadcastChannel.

### D3 Carets by surrounding text
Two copies of a note may differ for a moment, so a position alone lands in the wrong place. A caret is sent as its offset in the note's plain text plus up to 24 characters before and 8 after; the receiver finds the best match nearest the offset, then the nearer half, then the clamped offset. It is drawn as a widget decoration: a 2 px line in the person's avatar hue with their name above, never selectable, not in the history.

### D4 Avatars
Above the note, one avatar per person (not per device), at most five and "+n", with "Also here: names" for assistive technology.

## Risks / Trade-offs

- A caret can sit a few characters off during concurrent typing; it corrects on the next move. Accepted.
- One process only: a multi-instance deployment shows presence per instance. Self-hosted servers run one process.
