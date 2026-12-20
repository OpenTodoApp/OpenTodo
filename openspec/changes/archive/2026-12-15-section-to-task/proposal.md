## Why

At the bottom of a long list the next thing is **+ Add section**, so it is easy to click it when a task was meant. The title becomes an empty section, and the only repair is to delete it and type the task again (#3011).

## What Changes

- The section menu (heading, board column and command palette) offers **Turn into task** while the section has no open task: a task with the section's name is created in the same project or the Inbox, the section is deleted, and one Undo restores both.

## Capabilities

### Modified Capabilities

- `sections-and-boards`: a new requirement, Turn an empty section into a task.

## Impact

- `web/src/lib/undoActions.ts` (`sectionToTaskUndoable`), `web/src/app/Sections.tsx` and the palette's section commands, `docs/sections-and-boards.md`.
- No op, field or route changes; no dependency.

Out of scope: option 2 of the issue (an "Add a task" row at the end of the list, set apart from "Add section"), a section with open tasks, and turning a task into a section. Advances issue #3011 (no ROADMAP row).
