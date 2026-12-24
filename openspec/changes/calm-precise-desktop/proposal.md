# Proposal

## Why

On a phone OpenTodo is calm (calm-mobile). On a computer it still looks like parts of different apps: Today and Upcoming have a large title while every other page has a small one, rows spread their facts over the whole width in filled group bars, the time takes a column of its own, a reminder covers the list with six buttons, and a task opens as a separate page with half of it empty. The maintainer reviewed three clickable directions for web and desktop on 2026-12-24 and chose "B · Precisa", on the condition that it is not overwhelming; a calmer B (one line per task, only the columns a list needs, Calma's colours and spacing) was then prototyped on a busy Today and a long project and approved.

This change advances no ROADMAP.md item: it is an enhancement of the existing screens (scope rule of 2026-12-22: no new features).

## What Changes

- **One header on every page from 768 px.** Today and Upcoming take the compact header of every other page; the briefing becomes one quiet line under it.
- **One line per task.** From 40 rem a row is one line: the title, then the right-hand column's slots (labels, project, estimate, When). The time moves from its own column into the When slot at the end, so every title starts right after its checkbox. Slots no row of the list uses take no width, as today.
- **Quiet group headers.** Group bars lose their fill and their count pill: the label in the muted tone, the count as a plain figure, a hairline under it.
- **Search in sight.** From 768 px with a fine pointer the sidebar shows a search field with ⌘K under the workspace control, and New task beside the workspace control.
- **Reminders in a line at the foot of the column.** From 768 px with a fine pointer a reminder shows in one line at the bottom of the content column, with Done and 1 hour and their keys, instead of a toast over the list.
- **Tasks open beside the list.** The side panel becomes the default way to open a task from 1024 px; the docked panel shows the task's facts in a column on its right (Do, Reminder, Project, then what is set, then Add details).

## Out of Scope

- The phone (below 768 px), the touch tablet layout and the native shells: unchanged.
- The Settings layout, Notes and the board's cards beyond the quieter headers.
- Any data, sync or API change. Only the default of the existing `task_open` preference changes, read on the client; no field is added.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: Page template, Sidebar structure, Notices are toasts.
- `task-list-presentation`: One row anatomy, Time column, Group headers.
- `appearance-preferences`: Task opening preference (default `panel`).
- `web-app`: Task panel layout (facts column in the docked panel).
