## Why

A plan often starts as a note: a few headings with a list under each. Turning it into a project today means retyping every line, and the note and the project drift apart from then on.

## What Changes

- In a standalone note open for editing, **Make a project** (the `/` menu, and the touch toolbar's More menu) creates a project named after the note.
- Each heading with list lines under it becomes a section in the same order; each top-level list line becomes a task in the section of the heading above it, read like quick add. Ticked lines make completed tasks.
- Nested lines, paragraphs and lines that are already tasks stay as they are. At most 100 lines are turned at once.
- Turned lines become live task links (as Make tasks does); the tasks name the note as their origin; the project's note links back to the note.
- One Undo takes back the project and the lines together. Works offline: everything is ordinary ops.

## Capabilities

### New Capabilities
- `note-to-plan`: making a project from a note's headings and lists.

### Modified Capabilities

## Impact

- Web only: `lib/notePlan.ts` (reading lines, planning the project), `app/notePlanCommand.ts`, editor command `plan`, `ops.planProject` (shared with `createProject`). No sync, server or schema change.
