# Design

## Context

The planning list is a custom occupant of the shell's panel slot (`PlanPanel` in `PanelHost`). From 900 px (`SPLIT_QUERY`) the slot is a column beside the page; below it `PanelFrame` is a fixed sheet over the page, full width on a phone. `plan-list-tap-to-place` made the list usable there by closing it on a tap and opening it again after the placement (`useTapPlace`, `usePlacementReturn`). Dragging from the list already works with touch on wide screens: `PlanRow`'s pointer down starts the calendar's drag (`useCalendarDrag`), which lifts after a 350 ms hold, gives up on a move of more than 8 px before it (a scroll), and finds the drop under the finger with `elementFromPoint`.

## Goals / Non-Goals

**Goals:** below 900 px in the Day and the Week grid, the list and the grid on screen together; tap to place without the list going away; drag from the list with the long press the grid already uses; 44 px targets.

**Non-goals:** the Month, the Plan, the phone Week agenda; the Unscheduled lane; anything from 900 px; the list's content and sources.

## Decisions

**D1. One occupant, two places to draw.** The list stays the panel slot's occupant, so everything that knows about it keeps working unchanged: the menu item's check, the remembered open state, Plan from this frame (`openPlanPanel` in `FrameBand`), Escape and Close, switching to the Month (where the list goes back to covering the page). What changes is where `PlanPanel` draws: a calendar view that wants the split renders an empty half and registers it (`setPlanSplitHost`, a module store like the panel's own), and `PlanPanel` portals its frame into it, drawn in place (`PanelFrame inline`: no fixed position, no shadow, no safe-area padding). First considered: the list as the calendar's own state on a phone. Rejected: a second "is the list open" beside the slot's, and Plan from a frame or a switch to the Month would each need to know which one to open.

**D2. The halves.** The calendar's header (its title and its row of controls) stays at the top of the page; the space under it is shared. Portrait: the list above, the grid below, half each. Landscape (`landscape:`): the list at the start side, the grid at the end. A border separates them; no divider to drag. First considered: the list above the header too, as the issue sketches. Rejected after looking at it at 390 by 844 px: the header (title, range row) then sits in the calendar's half and leaves the hours about 250 px; under the header both halves get about 330 px, and Previous, Today and Next stay where they always are. The split exists while the list is open and the view shows a time grid below 900 px, which is the condition `useTapToPlace` already computes.

**D3. A tap keeps the list.** `useTapPlace` no longer closes the list: a tap starts the placement and shows the bar (`TapPlaceBar`, unchanged), the grid takes taps. `usePlacementReturn` still sends focus back to the next task (placed) or the same one (Cancel or Escape) inside the list, which is now in the page. Tapping another list task during a placement starts that one instead, as `s` does. While the bar shows, the header's placement status ("Placing … · arrows move · Enter places · Esc cancels") is left out: the bar says it, and on a phone those two lines came out of the grid's half.

**D4. Drag from the list is the existing drag.** Nothing new in the drag layer: with both halves on screen, `PlanRow`'s pointer down and the calendar's long press make the drop work. The drop's auto-scroll follows the grid's scroller as before. `PlanRow` gains `select-none` and no touch callout so iOS does not select the title during the hold, and `pointer-coarse:min-h-11` for 44 px rows.

**D5. Alternative to dragging.** The list's drag source (`sector-task` in `scripts/ux-audit/drag-alternatives.json`) names the tap placement bar as its alternative beside the task's When control.

**D6. Data model, budget, size.** No op field, no route, no server change; a placement is the same `setDueWithUndo` as before, so offline and convergence are unchanged. No dependency: image size and memory unchanged. Interface budget (`docs/interface-guide.md`): no new chrome row (the list's header is the list's own, as in the panel); scroll regions while split: the list, the grid and the grid's all-day region, three; no new shortcut; no sidebar change. The code is in the Calendar's lazy chunk.
