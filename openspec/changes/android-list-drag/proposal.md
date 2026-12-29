# Proposal

## Why

Dragging a task in the Android app's native lists works but is rough (#3492). The row follows the finger, but nothing else does: the list does not scroll when the finger reaches its top or bottom edge, so a task can only go somewhere already on screen; no line shows where it will land, and the place is counted from how far the finger travelled, so rows of different heights put it somewhere else; a section heading takes nothing, though the web list takes a drop on a heading, and a folded section cannot be reached at all; and a drop into another section of a project sorted by priority switches the project to manual order. The iPhone's native lists have the system's drag, which scrolls and opens a gap, and the web list has a drop line and drops on headings.

## What Changes

- **The Android list follows the drag.** The list, not the row, follows the finger once a row is held, so the drag lives on when the row scrolls away. The held row is lifted under the finger, a faint stand-in stays in its place, and a line shows where it will land, worked out from the rows on screen under the finger. Near the list's top or bottom edge the list scrolls, faster nearer the edge. A release without a move still opens the row's menu.
- **A heading takes a row.** Where a row may move into another section (`native-list-move`), the upper half of that section's heading, or a folded heading whole, lights up and takes the row last in that section, as the web list's drop on a section heading does.
- **A drop into another section keeps the list's sort.** In the Inbox or a project sorted by something other than manual order, a row dragged into another section moves to it and the list keeps its sort, which places it, as the web list's drop on a heading does. A drop within the same section still switches the list to manual order, as the web list's drop between rows does. This is the web app's side, so it applies to the iPhone too.

Not **BREAKING**: no op field, entity, route, setting, env var, contract change or dependency. The `reorder` intent is sent as before; a heading drop is a `reorder` into that section with the row last.

Out of scope: the iPhone's drag (the system's own, which already scrolls and shows the gap; a heading drop there would need a custom drag); dragging several tasks; the sideways gesture for subtasks (#3373).

Roadmap: a row under "One engine, native screens" ([ROADMAP.md](../../../ROADMAP.md)).

## Capabilities

### Modified Capabilities

- `native-surfaces`: a new requirement "The Android list follows a drag".

## Impact

- Android: `surfaces/list/ListDrag.kt` (new: the drag's state, the list's gesture, the line, the lit heading, the lifted row, the scrolling at the edges), `ListModel.kt` (`aim`, `dropped`), `ListScreen.kt` (rows no longer follow the finger themselves).
- Web: `web/src/lib/listReorder.ts` (`dropInSection` keeps the sort), `web/src/app/surfaces/useListView.ts`.
- No server, sync, schema or contract change.
