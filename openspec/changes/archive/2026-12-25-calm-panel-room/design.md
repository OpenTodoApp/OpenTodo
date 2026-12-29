## Context

The side panel's empty pane (task-side-panel D8) was designed for people who turned the panel on. calm-precise-desktop D6 made it the reading of an empty preference, so everyone got the empty pane.

## Decisions

### D1. The default panel waits for a task

With `task_open` empty the empty pane is not shown, so the slot takes no width until a task is docked. An explicit `panel` keeps D8 unchanged. This is the smallest rule that gives the approved full-width list, and it changes nothing for people who chose the panel themselves. The Inbox's own split (`page` users) keeps its rule (from 90 rem).

## Risks

- Two readings of "panel" differ only in the empty state. Settings shows "In a side panel" as selected in both cases. That's acceptable because choosing it explicitly is the only way to ask for the persistent pane.
