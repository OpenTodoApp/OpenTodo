## Context

The hosted rows support all configured swipe actions and the multi-action tray. Native lists support the original single action on each side.

## Decisions

Read the saved configuration when the frame starts and when settings return. A custom configuration selects the hosted list for task rows. Skip restoring an interactive native list from disk when custom gestures are active. The frame keeps its navigation bar and quick-add sheet.

## Acceptance

Changing a direction takes effect on an open list. Resetting both directions to their defaults returns to the native list.
