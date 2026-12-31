## Why

The add bar at the bottom of the list was an experiment. pixari wants the add field back at the top of the list, where it was before, keeping what the bar brought: its surface, suggestions, microphone and project colour.

## What Changes

- From 768 px the add bar sits at the top of the list, sticky under the page header, as the add field did before the bar.
- Its lists, cards and suggestions open just under the bar, at its left edge, never over the field and never out of the window.
- The chips the line understood sit inside the bar over the field, and the bar no longer repeats the title under them.
- Gone with the bottom position: toasts lifted above the bar, the selection bar taking the bar's place, the list's extra room at the end.

## Impact

- web-app: "The add bar at the bottom" (renamed "The add bar"), "The add bar's choices in one place", "Where a new task went", "Suggestions over the add bar" (renamed "Suggestions under the add bar").
- design-system: "Quick add field surface".
- Code: `TaskListView`, `stickyQuickAdd`, `anchored`, `TokenSuggest`, `revealRow`, `announceAdded`, `Toasts`, `QuickAdd`, `index.css`.
