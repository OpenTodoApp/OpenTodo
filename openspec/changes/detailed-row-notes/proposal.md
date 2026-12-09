# Proposal

## Why

A person moving from Todoist asked to read a task's notes in a list without opening the task. Short notes such as "100 für 1 Woche" under "12/2025" are often the whole point of the task, and today a list row shows them only as the notes marker beside the title. **Detailed** rows were made to show more of a task, but they leave the notes out. Boards already have a notes preview (`sections-and-boards` "Notes preview on cards"); lists have none.

## What Changes

- **A detailed row shows its notes.** Between its title and its details line, a row in the Detailed layout shows the first two lines of the task's notes as plain text, exactly as a board card's preview: muted, at the metadata size, formatting removed, read from the device's decrypted notes, nothing for notes the device cannot decrypt. Completed rows show theirs too.
- **Notes joins Show on rows.** "Show on rows" gets a Notes toggle, shown by default like every other property; turning it off removes the preview from that list's detailed rows. One-line rows are unchanged.
- **No repeated marker.** A row that shows its notes leaves out the notes marker beside the title.

Not **BREAKING**: no new op field, entity, route, setting, mandatory env var or dependency. `notes` is a new value in the existing `hidden_props` list; a client that does not know it ignores it, as for any unknown property.

Out of scope: notes on one-line rows and on phone rows; a choice of how many lines; showing completed tasks in place in a project list (a separate request).

Roadmap: adds a `detailed-row-notes` row to 0.20 "Everywhere" ([ROADMAP.md](../../../ROADMAP.md)).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `row-layouts`: a new requirement "Notes on detailed rows".

## Impact

- Web: `web/src/lib/types.ts` (`RowProperty`, `ROW_PROPERTIES`), `web/src/app/views/DisplayPanel.tsx` (the toggle's name, an existing string), `web/src/app/TaskRow.tsx` (the preview reuses `CardNotes`).
- Docs: `docs/row-layouts.md`.
- No server, sync or schema change.
