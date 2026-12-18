# Design: calendar-side-panel

Supersedes the calendar part of `task-side-panel` design D6.

- **D1 The calendar keeps a `panel` split without an empty pane.** `useCalendarSidePanel(selectedId)` (`calendar/useCalendarChrome.tsx`), called by Day/Week, Month and Plan, sets `setTaskSplit(true, undefined, 'panel')` while the account chose the side panel and the window is at least `SPLIT_QUERY` wide, the width where a list's panel docks. `openTaskPanel` then docks the task as it does beside a list, with the same panel, width, handle and Close. Without an empty pane the slot stays free for the planning list, so the calendar never shows "No task selected". Only the explicit preference counts: a touch tablet's default and narrower windows keep what they do today, so the phone is unchanged.
  - The slot keeps the side panel's width (`:root[data-task-split]`) while the split is on, the planning list included, so swapping the list for a task never moves the grid.
- **D2 One owner of the split.** In a project's Calendar layout the project's list hooks are still mounted; `useListSplit` gets `on: false` there so the calendar alone sets the split.
- **D3 The planning list comes back.** `usePlanPanel` watches the docked task (`watchPanelTaskId`): when a task leaves an empty slot on the same page and the planning list is remembered open (plan-list-remembered), it opens the list again. The list was never closed by the user, so it stays remembered open; leaving the page still closes both as before.
- **D4 Follow only a shown task.** While the slot shows a task, a new selection shows that task (`followTask`); while it shows the planning list, a selection leaves it, because selecting is how a block is dragged and nudged.
