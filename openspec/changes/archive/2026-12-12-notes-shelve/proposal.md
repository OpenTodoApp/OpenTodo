# Proposal

## Why

A note that has served its purpose still sits in the List, the Stream, the Graph and the sidebar's recent notes. The only way to clear it away is the Trash, which deletes it. People keep many such notes (a finished trip plan, last year's meeting notes) that they want out of sight but findable. Resurface (release 5) also needs a way to say "not this one any more".

## What Changes

- **Shelve** a standalone note: it leaves the List, the Stream, the Graph and the sidebar's recent notes, and stays in search and the palette. **Unshelve** brings it back.
- A synced field `note.shelved_at` (an instant, null when the note is on the page), additive in the op schema.
- Shelve and Unshelve in the note's menu (List, Stream, the open note), in the bulk Actions for ticked notes, and on `e` for the focused or ticked notes. One Undo. Not offered to viewers.
- The search word `shelved` makes a chip that lists only shelved notes. Words typed in the search field find shelved notes too; their rows say "Shelved".
- The open note of a shelved note says "Shelved" beside its title, like Template.

Out of scope: Resurface (release 5) and its Keep; shelving task and project notes (only standalone notes have the field).

Not **BREAKING**: one additive op field, no new environment variable. An older client ignores the field and keeps showing the note.

Advances the ROADMAP item "Notes area".

## Capabilities

### Modified Capabilities

- `standalone-notes`: new requirement "Shelving a note".
- `notes-page`: new requirement "Shelved notes leave the lists".

## Impact

- `internal/sync/ops.go` Schema and the generated op schema.
- Web: `lib/types.ts`, `lib/noteList.ts`, `lib/noteQuery.ts`, `lib/noteBulk.ts`, the Notes page, Stream, sidebar, note menu and open note, shortcuts and locales.
- Docs: the notes help.
