# Calendar follows "Click a task to"

## Why

GitHub issue #3161: with "Click a task to: Open details" a click opens a task in every list, but the calendar still needs a double-click. People who plan from the calendar expect the same click everywhere.

## What Changes

- Under "Open details", a mouse, trackpad or pen click on a task in the calendar's Day, Week, Month and Plan (blocks, all-day rows, multi-day bars, Month and Plan rows, tasks in a slot) selects it and opens it as a double-click does: its page, or the dialog with "Open tasks: In a dialog". This holds in Calendar and in a project's Calendar layout.
- Under "Select, then edit the title" nothing changes: a click selects, a double-click opens.
- Touch keeps its own taps (a second tap opens), and a drag never opens.

No new op field, route, setting or environment variable. Not **BREAKING**.

## Out of scope

- "Open tasks: In a side panel" in the calendar. The calendar keeps the planning list in the panel slot and opens the task page (`web-app` "Task details in a side panel", design D6 of `task-side-panel`: two occupants cannot share the one slot). Changing that is a design decision of its own.
- The planning list's rows, which place tasks rather than open them.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `task-list-presentation`: "Click a task to" also governs clicks on calendar tasks.
