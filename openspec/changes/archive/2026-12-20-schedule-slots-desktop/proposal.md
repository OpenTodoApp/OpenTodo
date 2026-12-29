# Slots in the desktop When editor

## Why

GitHub issue #3171: on a phone, the Schedule sheet offers the day's slots ("Add to Admin 14:00"); on a desktop or tablet, adding a task to a slot means opening the calendar and dragging it. The maintainer chose variant A of the workbench proposal (PR 3296): a short list under the calendar in the When editor's Do on segment.

## What Changes

- Do on shows, between the calendar and the time of day row, the slots of today and of the task's Do on day that don't hold the task yet, sorted by time, at most four, as "Add to Admin 14:00" (with the day when it isn't today).
- Choosing one adds the task to the slot exactly as a drop on the slot does (same batch, same Undo, same refusals).
- Nothing shows when there is no such slot, or the task is read-only.
- The choices come from the same hook the phone's Schedule sheet uses, moved to its own module.

No new op field, no route, no environment variable. ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `calendar-slots`: slots offered in the desktop When editor.
