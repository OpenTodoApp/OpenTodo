## Why

A task with a time dragged onto another part's heading kept its time, so to the person it looked as if the drop did nothing, or the task went back to its time's part (#4123). pixari chose in Factory (OT-1691): the drop removes the time and the task keeps only the part.

## What Changes

- A drop on a part's heading, or at a line between a part's rows, also removes the due time and its zone of a timed task, in the same batch and Undo. Shift+E, the Day part menu and the palette still keep the time.

## Impact

- `web/src/lib/dayParts.ts` (`partDropPatch`), `undoActions.ts` (`partDropUndoable`), `viewOrderMove.ts` (`dropInDay`), their tests; spec day-parts.
