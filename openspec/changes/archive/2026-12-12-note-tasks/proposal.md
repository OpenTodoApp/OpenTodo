# Proposal

## Why

A note often holds something to do. Today the only way to act on it is Turn into task, which moves the text into a task and sends the note to the Trash. That loses the note: an idea, a meeting log or a plan is still worth keeping after a task comes out of it. Nothing links the task back to where it came from either.

## What Changes

- **Make task** on a standalone note creates a task and keeps the note. The task takes the note's title (an untitled note's first line), project and labels. Its origin is the new kind `note`, pointing at the note, so the task's origin chip opens it. One batch, one Undo.
- Make task is in the note's menu (List, Stream and the open note), as an icon in the Stream's row actions, and on `t` for the focused note. Turn into task stays for people who want the note gone.
- **Tasks from this note**: under an open note, the tasks made from it, as compact task rows that can be ticked. Nothing is drawn when there are none.
- **A task count on Stream entries**: "2 tasks" in the meta line when tasks were made from the note, done ones not counted.
- **A new origin kind, `note`**: `id` is the note's id, an optional `title` the note's title when the task was made; no `url` and no `provider`. Its chip reads the title (else "Note") with a note icon and opens the note in the app. `origin: note` finds these tasks in a filter.

Out of scope, for later changes of the plan:
- Make task on a single line, which leaves a live task line (`live-task-lines`);
- Make task in the selection bubble and the block handle.

No **BREAKING** change: the origin kind list is closed but additive; an older client shows the chip with the note's id and keeps the value. No new op field, environment variable or schema change.

Advances the ROADMAP item "Notes area".

## Capabilities

### Modified Capabilities

- `task-management`: "Task origin" and "Origin validation" gain the `note` kind.
- `standalone-notes`: new requirements "Making a task from a note" and "Tasks from this note".
- `notes-page`: new requirement "Task count on Stream entries".

## Impact

- `internal/origin` (kind, validation, label) and its shared vectors; the rules engine and filters accept the kind through `origin.Kinds`.
- Web: `lib/types.ts`, `lib/taskOrigin.ts`, `lib/noteOps.ts`, `app/OriginChip.tsx`, the note menus, the Stream, the note page, filter suggestions and rule conversion, shortcuts and locales.
- Docs: `docs/api.md` (origin kinds), the notes help page, the keyboard page.
