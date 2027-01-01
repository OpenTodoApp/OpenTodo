# Design

## D1. Reminder is a row with choices

With the task's reminders (`reminderList`, from `useTaskReminders`), the `task-page` view's Reminder row carries `choices` instead of an `action`: `RELATIVE_PRESETS` and, with a deadline, `DEADLINE_PRESETS`, the task panel's own lists and words, then Custom… (the `page` intent). A preset the task has (same kind and offset) is `selected` and sends `unremind` for that reminder; any other sends `remind`. At most eight choices, the row's limit. Without the list (a fixture, an older host) the row opens the web page as before. A read-only or done task has neither.

## D2. The `remind` and `unremind` intents

`remind` `{ids: [task], offset, from?}` calls `addReminder` with `kind` `relative` (or `deadline` when `from` is `deadline`) and `offset_minutes` `offset`, as the panel's menu does; one task, an integer offset within a week. `unremind` `{ids: [task], reminder}` calls `deleteReminder` for a reminder of that task, else `not-found`. Neither carries an Undo: the panel's Add reminder and Delete reminder have none, and the menu's check shows the state at once.

## D3. No new words

Every label is the panel's; the answers carry no message.
