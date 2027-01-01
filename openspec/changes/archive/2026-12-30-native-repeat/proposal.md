# Proposal

## Why

The native task page on iPhone shows Repeat, but a tap opens the whole web task page to change it. Making a task repeat every week is a two-second choice that today costs a page load and a scroll. pixari asked for as many native parts as make sense (rented Mac day, 30 Dec 2026).

## What Changes

- On the native task page, Repeat opens a native menu with the task panel's five presets (Every day, Every weekday, Every week on its weekday, Every month on its day, Every year on its date), Doesn't repeat, and Custom…, which opens the web task page for the full rule editor. The current choice is marked; a rule no preset matches marks Custom….
- A preset or Doesn't repeat is written as the task panel writes it, with its Undo, through a new `repeat` task intent carrying the rule. No task semantics in Swift: the shell draws the menu as it draws Priority.
- The presets move to one module the task panel and the task page share.

Out of scope: reminders natively (next change), the quick sheet, Android (it has no task page yet), iPad (the floating panel). No op field, route, setting, environment variable or dependency.

Roadmap: none (an enhancement of the native screens).

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

Contract `mobile/contract/schema/channel.json` (optional `rule` on `ShellTaskIntent`, under `x-since` 6, not released) and the generated files; fixture `task-page.json`; web `lib/repeatPresets.ts` (new), `app/task-detail/WhenControl.tsx`, `app/surfaces/taskPageView.ts`, `lib/intents/tasks.ts`, `lib/undoActions.ts` (`recurrenceUndoable` also answers its undo entry). iOS: none (the task page draws `choices` already).
