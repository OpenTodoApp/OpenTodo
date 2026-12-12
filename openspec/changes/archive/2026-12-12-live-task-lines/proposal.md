# Proposal

## Why

Make tasks already turns a note's checklist lines into tasks and leaves a link to each in its place, and the link shows the task's title and done state. But the line stops being something you can tick: the checkbox becomes a link icon, and completing the task means opening it. A meeting note that became an action list should stay one, ticked where it is read.

## What Changes

- **Task lines.** A paragraph whose only content is a link to a task reads as a task line: the task's circle at the line's start in place of the link's icon, then the title. Ticking the circle completes the task (and reopens it when done), with the task row's feedback and one Undo. Completing the task anywhere else ticks the line, because the line reads the task's state.
- This holds in the editor (a decoration on the paragraph, recomputed with every change, so typing beside the link turns the line back into text) and in rendered Markdown (the Stream, task notes, previews).
- The circle is a button named "Complete {title}" / "Reopen {title}", pressed state for done, a 44 px target on touch.

Out of scope: Make task on lines that are not checklist lines; a date chip on hover.

No **BREAKING** change: nothing is stored differently; the note still holds a Markdown link.

## Capabilities

### Modified Capabilities

- `rich-text-editing`: new requirement "Task lines".

## Impact

- `web/src/app/RefChip.tsx`, `web/src/app/editorRef.tsx`, `web/src/app/MarkdownView.tsx`, `web/src/lib/editorTaskLines.ts` (new), `web/src/lib/richtextEditor.ts`, `web/src/index.css`.
