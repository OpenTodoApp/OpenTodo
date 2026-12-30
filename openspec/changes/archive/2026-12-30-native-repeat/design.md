# Design

## D1. Repeat is a row with choices

The `task-page` view's Repeat row carries `choices` instead of an `action`, as Priority does: `repeat:daily`, `repeat:weekdays`, `repeat:weekly`, `repeat:monthly`, `repeat:yearly` (`repeatPresets`, built from the task's day in the person's zone, today without one), `repeat:none` (Doesn't repeat) and `repeat:custom` (Custom…, the `page` intent to the web task page). One is `selected`: the preset whose rule is the task's, Doesn't repeat without a rule, Custom… for any other rule. A read-only or done task has neither choices nor action. The shell draws `choices` as a native menu already; no Swift changes.

## D2. The `repeat` intent

`{action: "repeat", ids: [id], rule?}` writes `rule` through `recurrenceUndoable`, the task panel's preset write, as one step of undo history; no `rule` stops the repeat. The answer carries the step's undo token and "Task updated". An unreadable rule answers `invalid`; more than one task answers `invalid`. A change that reaches past records goes through `setRecurrence` as on the web, without an undo token.

## D3. One list of presets

`lib/repeatPresets.ts` holds the presets the task panel's Repeat segment built inline, with the same labels and rules; the panel and the view both call it, so the two never disagree.

## D4. Contract

`ShellTaskIntent.rule`, optional, under `x-since` 6, which is not released (the task page is new in it): no capability, since a shell that asks for `task-page` is the one that draws its choices.
