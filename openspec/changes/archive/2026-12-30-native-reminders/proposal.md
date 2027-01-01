# Proposal

## Why

On the native task page, Reminder opens the whole web task page, so "remind me an hour before" costs a page load. The task panel already offers presets for it. pixari asked for as many native parts as make sense (rented Mac day, 30 Dec 2026).

## What Changes

- On the native task page, Reminder opens a native menu with the task panel's presets: at the due time, 10 and 30 minutes, 1 hour and 1 day before, and, for a task with a deadline, on the deadline and 1 day before it. A preset the task has is checked; picking it again removes that reminder. Custom… opens the web task page, where every reminder can be edited.
- Two new task intents, `remind` (a preset's offset, from the due time or the deadline) and `unremind` (one reminder), written as the task panel's Add reminder and Delete reminder.
- The row's value stays the count of reminders.

Out of scope: editing a reminder's time natively, location reminders, snooze, Android, iPad. No op field, route, setting, environment variable or dependency.

Roadmap: none (an enhancement of the native screens).

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

Contract `mobile/contract/schema/channel.json` (optional `offset`, `from`, `reminder` on `ShellTaskIntent`, under `x-since` 6, not released) and the generated files; web `lib/liveData.ts` (`useTaskReminders`), `app/surfaces/TaskPageHost.tsx`, `app/surfaces/taskPageView.ts`, `lib/intents/tasks.ts`. iOS: none (the task page draws `choices` already). Stacked on `native-repeat`, which touches the same rows.
