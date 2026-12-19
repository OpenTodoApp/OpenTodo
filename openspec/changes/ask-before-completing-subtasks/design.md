# Design: ask-before-completing-subtasks

## D1. A third value of the same field

`user_prefs.complete_subtasks` gains the value `ask`. The field is a string, and every reader on main compares it with `keep` (`keepsOpenSubtasks` in `web/src/lib/subtasks.ts`, `sync.KeepsOpenSubtasks`, the rules engine), so older clients, older servers and every path that cannot ask already read `ask` as "complete them" with no code. A second preference ("ask first") was rejected: two controls with four combinations, one of them meaningless.

Data model: no new field. A client without this change shows the switch as on; turning it writes `keep` or empty and so replaces `ask`, converging last-writer-wins.

## D2. Asked in the interface, planned as today

The question sits above the plans, not in them: the two entry points a person uses, `completeWithUndo` and the bulk complete, count the open descendants, ask, and pass `keep` to the planners that already take it (`planComplete`, `planCompletePlain`). `lib/` paths that call `completeTask` directly (shell and widget actions, app intents) stay without a dialog. The count is read from the local database, so it works offline. The motion, sound and haptic cue of a completion start after the answer.

Rejected: completing first and offering "Complete subtasks too" in the toast. It does not stop the case the issue describes, a parent ticked by mistake, and the toast leaves after a few seconds.

## D3. The setting

The switch row becomes a row with a three-way choice, using the settings controls that exist. Its label stays "Complete subtasks with parent" unless the maintainer prefers another. New strings (two options, the dialog title with its plural, two buttons) go into every catalogue.

## D4. The API

`GET /api/v1/me` gains `complete_subtasks` beside `keep_open_subtasks`, listed in `limitedTokenMeFields` too, and recorded in the v1 surface snapshot. Turning `keep_open_subtasks` into a string was rejected: the v1 surface only grows.

## D5. Interface budget and size

No row of chrome above a list, task property, destination, scroll region or shortcut. One dialog from the overlay module (`Dialog`, a bottom sheet on phones). No dependency; no effect on the image; the dialog can be a lazy chunk, so the first load gains only the check of the preference.

## Open questions

Each with what this proposal does now:

1. Where nobody can be asked, should `ask` complete the subtasks or keep them? Proposed: complete them, like an older client. Keeping them would be the careful reading for notification and widget actions.
2. Should the native screens ask in this change? Proposed: no, later, once the web app's version has settled.
3. Should Close the day ask for tasks decided as done? Proposed: no.
4. Is the `complete_subtasks` member of `GET /api/v1/me` wanted? Proposed: yes.
