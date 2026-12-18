# The calendar opens tasks in the side panel

## Why

GitHub issue #3161, point (b): with "Open tasks: In a side panel" a task opens beside every list, but the calendar opens its page. People who plan from the calendar lose their place each time they read a task. `task-side-panel` left the calendar out (design D6) because the planning list uses the same slot. The maintainer decided (2026-12-18) that the task takes the slot and the planning list comes back when the task closes.

## What Changes

- With "In a side panel", from the side panel's width, a task opened in Day, Week, Month or Plan, in Calendar and in a project's Calendar layout, shows in the shell's panel slot, in place of the planning list when that is open.
- Closing the task brings the planning list back if it was open before.
- While a task shows there, selecting another task in the calendar shows it, as the cursor does in a list. The calendar has no "No task selected" pane, and a selection alone never replaces the planning list.
- Phones and narrower windows, and the other preferences, keep opening as before.

No new op field, route, setting or environment variable. Not **BREAKING**.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `web-app`: "Task details in a side panel" covers the calendar views; "Task detail panel" names them among the pages that keep a split.
- `app-shell`: "The panel slot has an address" says a task takes the planning list's place.
