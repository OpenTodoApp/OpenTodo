# Proposal

## Why

Setting a date and a repeat rule from a list takes two trips: the row's Schedule (and the inline edit bar's Date) opens a popover with Do on only, so the repeat needs the task opened (GitHub issue #2143, second request). The task panel already has the answer: its When popover holds Do on, Start, Deadline, Repeat and Reminders as tabs.

## What Changes

- **Schedule opens the When popover.** The row's Schedule action and the inline edit bar's Date open the panel's When popover, anchored where they are, on its Do on tab. Its tabs reach Repeat (the presets and Custom…), Start, Deadline, Reminders and Sector, so a date and a repeat rule are set without opening the task. Clear clears the shown tab, as in the panel.
- The popover's title reads When, as in the panel.

Unchanged: the row actions still appear only while the pointer is over the row or focus is in them (the first request of #2143 describes the shipped behaviour); every choice writes through the same path as in the panel, with Undo; the phone's Schedule sheet; `s`.

## Capabilities

### Modified Capabilities

- `task-list-presentation`: "Revealed row actions": Schedule opens the task panel's When popover on Do on.

## Impact

- `web/src/app/task-list/RowSchedule.tsx` (now the panel's `WhenEditor`), `web/src/app/task-detail/WhenEditor.tsx` (Add a location… optional), `inlineEditor.test.tsx`, `docs/recurring-and-reminders.md`.
- Lazy as before: no change to the entry bundle. No data change, no new op field, no new dependency.
