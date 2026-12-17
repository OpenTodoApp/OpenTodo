# Deadline… and Blocked by… in a task row's menu

## Why

GitHub issue #3105: while processing tasks in Today or the Inbox, a person looks in a row's right-click or ⋯ menu for a deadline and for a blocker and finds neither; on the web, Blocked by is only reachable from the task panel or the `b` key, which few find.

## What Changes

- One task's row menu (right-click, ⋯ and touch hold) offers **Deadline…** and **Blocked by…**, after Priority and Date, showing the `d` and `b` shortcuts.
- Each opens the task as Open details does (its panel, dialog or page) with that field's picker open, the same picker the task panel shows and the one `d` and `b` open.
- Only for one task the user may edit, in the list layout where the menu already offers Edit and Open details; a menu for several selected tasks and a viewer's menu do not offer them.

No new op field, no route, no environment variable. The pickers write as before.

## Out of scope

- The rest of #3105: a folded, nested project picker, and linking notes to tasks.
- Setting a deadline or a blocker on several tasks at once.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `web-app`: a task row's menu offers Deadline… and Blocked by….
