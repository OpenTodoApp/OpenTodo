# Proposal

## Why

On a phone, **Plan from a list** covers the whole calendar (#2099, andrew-manger). Since `plan-list-tap-to-place` a task is planned with two taps, but the list closes after the first tap and opens again after the second, so clearing an Inbox into a day is a loop of list, calendar, list, calendar, one task at a time. Dragging a task from the list onto the calendar, which a phone already does for the blocks of the calendar (hold, then move), is impossible because the list and the calendar are never on screen together.

## What Changes

- **The list and the calendar share the screen.** Where the panel slot would cover the calendar and the view shows a time grid (the Day, and the Week while it shows its grid), the calendar's header (its title and row of controls) stays at the top and the planning list and the grid share the rest: the list above the grid in portrait, beside it at the start side in landscape. Close on the list gives the calendar the whole page again.
- **Tap a task, tap a time: the list stays.** A tap on a list task starts the placement and shows the bar with its title and Cancel, as before, but the list no longer steps aside, and the header no longer repeats the bar's status. A tap on an empty time plans the task there with Undo and focus moves to the next task; tapping another task first switches the placement to it.
- **Drag from the list.** Holding a list task and moving it onto a time, or onto a day's Unscheduled lane, plans it there, with the calendar's own long press: a move before the hold scrolls the list. Tap to place stays the way to do it without dragging (WCAG 2.2 2.5.7).
- **Touch size.** On a touch screen a list task is at least 44 px tall, and a hold never selects its text or opens the system's callout.

Out of scope, each a later change if wanted: the Month, the Plan and the Week below 640 px (no times to drop on; the list keeps covering them as today); removing or moving the Day's Unscheduled lane (the issue's second point: the lane is also where a block goes to lose its time, so taking it away is a decision of its own; on a touch screen it already folds behind one header); placing several tasks at once; a resizable divider between the halves; anything from 900 px, where the list sits beside the calendar.

Advances the ROADMAP item "Shells that feel native" (the phone reads like an app).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `time-blocking`: "Tap to place from the planning list" becomes the split planning list: the list shares the screen with the grid, stays open through a tap placement, and takes a drag onto the grid.

## Impact

- Changed: `web/src/app/calendar/PlanPanel.tsx` (the list draws into the calendar's half when the calendar offers one), `web/src/app/PanelFrame.tsx` (an in-page variant), `web/src/app/calendar/tapPlace.tsx` (the tap no longer closes the list), `web/src/app/CalendarView.tsx` (the split), `web/src/app/calendar/SectorGroups.tsx` (`PlanRow` touch size), `scripts/ux-audit/drag-alternatives.json` (tap to place named as the list's alternative to dragging).
- Tests: `web/src/app/calendarPlanPanel.test.tsx`.
- No op field, no route, no server change, no environment variable, no dependency. All of it is in the Calendar's lazy chunk.
