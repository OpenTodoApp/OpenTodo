# Proposal

## Why

Owner feedback before the release (GitHub issue [#2408](https://github.com/OpenTodoApp/OpenTodo/issues/2408)): the completion circle sits too far in, the count beside a group heading reads as part of the date ("Wednesday 9 Dec 3"), the project crowds the counts before it, a group's last row has too much room under it, and the row's facts want a clearer hierarchy and alignment.

Measured at 1280 px: every row reserves a 16 px slot for a fold arrow it rarely has, so the circle stands 32 px in while the group bar's chevron is at 8 px and its label at 26 px; the count is faint text 6 px after the label; the title runs flush into the property column; a Detailed row's details line starts 12 px right of its title; the Inbox's source line zig-zags between under and beside the title; every row keeps an empty 6 rem end for an origin no task has; date groups and sections leave different gaps.

## What Changes

- **One leading edge.** The circle stands at the row's 8 px inset, where the group bar's chevron starts. Nothing is reserved before it on a mouse: the fold arrow hangs before the circle. On touch the row keeps a 24 px lead so the arrow's 44 px area still ends where the circle's begins; the bar keeps the same lead. One level of subtasks is one circle and its gap, so in a list without a time column a subtask's circle stands under its parent's title.
- **Group headers follow the rows.** A collapsible header's chevron stands over the circles and its label where the titles start. The count is a small pill after the label, on every group header (lists, boards, the phone).
- **Calmer facts.** 12 px always between the title (with its marks) and the property column; the Detailed details line starts under the title; the Inbox's source line is always the line under the title; the row's end takes no room when no task of the list has an origin or an urgency score.
- **One group rhythm.** 12 px under every group's last row.

Out of scope: the phone's own rows (`web/src/phone`), the page's padding and header (another change), the slot widths, the time column, the hover actions' look, and any new property. No ROADMAP.md item; it is polish of the shipped task list. Nothing is **BREAKING**: presentation only, no data, op or setting changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-list-presentation`: "One row anatomy" (the leading edge, the indent step, the gap before the column, the empty end) and "Group headers" (the columns, the count pill, the group rhythm).

## Impact

- Web only: `web/src/app/TaskRow.tsx`, `web/src/ui/patterns/ListGroupHeader.tsx`, `web/src/index.css`, `web/src/lib/rowSlots.ts`, the add and subtask lines, the drop line's indent, the sub-project rows and the skeleton row.
- Visual baselines of every story with task rows or group headers change.
- No new dependency, no bundle growth beyond a few class names.
