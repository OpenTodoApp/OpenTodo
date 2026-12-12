# Design

## Context

Tasks carry an optional `origin` (task-origin), a closed list of kinds validated in `internal/origin` and mirrored in `web/src/lib/taskOrigin.ts` against shared vectors. On an encrypted account the origin is a content field, so the server never reads it. Standalone notes are rows of the `note` entity; `noteToTask` turns one into a task and tombstones it.

## Goals / Non-Goals

Goals: a task made from a note that keeps the note, a way back from the task to the note, and the note showing what came out of it. Non-goals: line-level tasks (release 4), a server-side index of tasks by note.

## Decisions

### D1. The link is the task's origin, kind `note`

`{kind: "note", id: <note id>, title?: <note title>}`. The origin already syncs as one value, is encrypted on encrypted accounts, shows as a chip in rows and the task page, and filters by kind. A new op field (`note_id`) would need a schema change and a second way to say where a task came from. Alternatives: a `[[note]]` link in the task's description (it is text the user can edit away, and the backlink lists every mention, not tasks made from the note); a separate link table (server work for a device-side need).

`url` and `provider` are refused on the kind: a note opens in the app by its id, never by an address, so a crafted origin cannot point the chip elsewhere.

### D2. The chip opens the note in the app

A `note` origin's chip is a button. Activating it reads the note from the device: when it is there and not in the Trash, the app opens it at `/notes/<id>`; otherwise a short message says the note is no longer here. The check runs on activation because the chip is drawn in every task row, which loads with the app's first chunk, while the notes' live snapshot is part of the lazy Notes page: subscribing each row to the notes would pull it into the first load.

The label is the stored `title`, else "Note", for the same reason. In a task row the chip is the note icon alone (the title as its tooltip and name): the task's title usually repeats the note's, and the row's origin track is too narrow for a title. The note may be renamed later; the task page and the list under the note read live data.

### D3. Make task copies no text

The task gets a title, project and labels; the description stays empty. The note holds the text, and the chip is one tap away. Copying the body would make two copies that drift. Turn into task keeps its behaviour (the text moves, the note goes).

The title: the note's title; for an untitled note, its first line (`firstLineOf`, 80 characters); else "Untitled note". The origin's `title` is the same text, cut to 500 characters.

### D4. Tasks from this note are computed on the device

The open note lists the live tasks whose origin is `{kind: "note", id}`: open ones first in their order, then done ones, as compact task rows (`TaskRow` in its compact form). The Stream counts the open ones per note from the same live task list in one pass (a map from note id to count), so an entry costs a lookup.

### D5. Placement and keys

- Note menu (List rows, Stream entries, the open note): Make task above Turn into task. Make task takes the task icon; Turn into task an arrow, so the two never read as one.
- Stream row actions: Pin, Make task, More (the plan's order).
- `t` on the focused note row in the List or the Stream (local, like `p`).
- After Make task: the Undo toast "Task made" and the task stays where it is; nothing opens, so making several in a row is quick.

Viewers are offered none of it, as for Turn into task.

## Risks / Trade-offs

- An older client shows the chip with the note's id and no link. Acceptable: the value is kept, as for `obsidian` before.
- A stored title goes stale after a rename. The chip's tooltip and the task page read the live title.
- A note moved into another sharing scope gets a new id (notes-follow-their-project); its tasks' origins then point to the old id and show without a link. Rare, and the chip still names it.
