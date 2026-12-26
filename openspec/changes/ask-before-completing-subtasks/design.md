# Design: ask-before-completing-subtasks

## D0. Why this comes back after keep-open-subtasks

#1835 asked for the option to keep open subtasks and named a confirmation dialog as an optional enhancement that "would preserve the current fast workflow while giving users control over unfinished subtasks". The maintainers' answer there left open "whether the choice should be an option or a question when you complete the parent". `keep-open-subtasks` then records: "The owner chose one setting rather than a question on every completion", and lists the dialog as out of scope. The `subtasks` spec says since: "the client SHALL NOT ask on each completion".

This change keeps that choice for everyone who does not opt in:

- The default and `keep` never ask. The spec still says the client SHALL NOT ask, now "unless the preference is `ask`".
- With `ask`, a task without open subtasks never asks, nor does a repeating task that moves on. The question only appears when a tree would be completed.
- It is not a second setting. It is a third option of the one control, so Settings gains no row.

What #3253 adds to the earlier discussion: one setting cannot serve a task where the right answer differs from one time to the next (the house cleaning with a subtask per room), and a parent ticked by mistake completes a whole tree, which Undo only repairs while it is noticed. The maintainers' first answer on #3253 calls the opt-in, with today's default untouched, "the right shape" and says the direction is not decided.

The cost: one more option in Settings, one dialog, seven new strings, and the limit described in open question 1.

## D1. A third value of the same field

`user_prefs.complete_subtasks` gains the value `ask`. The field is a string without a list of allowed values (`internal/sync/ops.go`), and every reader on main compares it with `keep` (`keepsOpenSubtasks` in `web/src/lib/subtasks.ts`, `sync.KeepsOpenSubtasks`, the rules engine, the on-device assistant, `GET /api/v1/me`), so older clients, older servers and every path that cannot ask already read `ask` as "complete them" with no code. A second preference ("ask first") was rejected: two controls with four combinations, one of them meaningless.

Data model: no new field. A client without this change shows the switch as on; turning it writes `keep` or empty and so replaces `ask`, converging last-writer-wins.

## D2. Who asks

The rule: a completion a person makes by hand in the web app asks; everything else does not. The question sits in `web/src/app`, above the plans, not in them. It counts what "Complete all" would add, asks, and hands the answer down as an explicit `keep`. Today the functions below read the preference themselves (`keepsSubtasksNow`); each gains an optional `keep` that overrides it, and only the planners (`planComplete`, `planCompletePlain`, `planRule`, `planCarryOver`) take one already.

The entry points that ask, as they are on main:

| Entry point | Reached from |
| --- | --- |
| `completeWithUndo` (`app/undoable.ts`) | rows, keys and Vim keys, the swipe on a phone, the task panel and page, Triage, Focus, the calendar, Plan, the dashboard, a task chip in a note, the assistant's blocks, the palette's task command |
| `runBulk` (`app/bulk/BulkActions.tsx`) | the bulk bar, the keys and the palette on a selection |
| `dropOnPanel` (`lib/undoActions.ts`) | a card dropped on a column whose on-drop rule completes it |
| `actOnOccurrence` and `actOnOccurrenceUndoable` (`lib/occurrenceActions.ts`) | "Complete this occurrence" when the plan ends the series |
| `CompleteLinkConfirm` | a complete link; it shows the question in its own dialog |
| `CloseDay`: the tick on the Done step, and `closeTheDay` | Close the day |

Paths that stay without a question: `lib/shellActions.ts` (notification and widget actions), `lib/intents/tasks.ts` (the native screens), `lib/seriesRepair.ts` (a series that ends by itself), `lib/assistantDevice` (the on-device assistant), and the server.

The count is read from the local database through a live query, so it works offline and follows a sync while the dialog is open. The motion, sound and haptic cue of a completion start after the answer.

Decisions inside this rule:

- **A drop on a column that completes asks.** The rule is automation in name, but the person drags the card and sees the result, and `custom-views` says a drop follows the single-task rules. "Cancel" drops nothing: no part of the rule is written and the card returns.
- **A complete link asks in its own dialog.** It already asks "Complete task". A second dialog after it would be two questions for one tap on an NFC tag, so its buttons become Cancel, "Only this task" and "Complete all" when there is something to ask.
- **Close the day asks, once.** It has two completions. A tick on the Done step is an ordinary write with its own toast, the same as ticking a row, so it asks like one. A task decided as done on "What moves" is written when the person activates "Close the day", in one batch that `weekly-review` routes "through the same path as bulk actions"; a person is there, it is a deliberate press, and it is the one place where several trees can be completed at once. So it asks like a selection: once, before the batch, and "Cancel" leaves the step and every decision as it was. Not asking was the first draft; it would have left a by-hand completion that silently completes trees for someone who chose to be asked.
- **The focus starts on "Only this task".** The option exists to stop a tree from being completed by accident. With the focus on "Complete all", the completion key and then Enter would do exactly that.
- **A caller learns about "Cancel".** `completeWithUndo` returns nothing today, and some callers go on as if the task were done: Triage shows the next task, the calendar moves the selection, and Focus ends its session before the task is completed. It returns whether the task was completed, these callers go on only then, and Focus asks before it ends the session.
- **The in-app assistant does not ask.** It acts for the person like the other agent tools, and it proposes its changes for review before anything is written (`in-app-assistant`).

Rejected: completing first and offering "Complete subtasks too" in the toast. It does not stop the case the issue describes, a parent ticked by mistake, and the toast leaves after a few seconds.

## D3. The setting and the dialog

Patterns used, from `docs/design-patterns.md`:

- "A row": the setting stays one `SettingRow` in the `SettingsSection` "Tasks".
- "The control for a setting": the `Switch` becomes a `RadioGroup` (`list`), "one choice among two to six". Not a `SegmentedControl`, which is for switching a view in place. It saves when it changes, with no Save button and no toast.
- "Close or Done": the dialog's buttons say what they do ("Complete all", "Only this task"); "Cancel" dismisses.
- The dialog is `Dialog` from the overlay module, a bottom sheet on phones, as `CompleteLinkConfirm` uses it.

The label stays "Complete subtasks with parent" (four words, the Settings limit), with no helper text. New strings in every catalogue: the options "Complete them", "Keep them open" and "Ask each time", the question with its plural, "Complete all", "Only this task" and "Only these tasks".

Proposal stories, to be drawn in `web/src/proposals/ask-before-completing-subtasks.stories.tsx` once the direction is decided, and chosen by the maintainer before anything is built (`docs/design-system.md` "Proposing a design"):

- `Proposals/ask-before-completing-subtasks` **A: The question**: title and three buttons.
- **B: The question with the subtasks**: the same, with up to five open subtasks listed and "and N more".
- **The setting**: the row with the `RadioGroup`.
- **The complete link**: its dialog with the question.

No story is drawn yet and no alternative is chosen. No new pattern is added; if the maintainer sees the three-button question as one, it gets its entry in `docs/design-patterns.md` in the same change.

## D4. The API

`GET /api/v1/me` gains `complete_subtasks` beside `keep_open_subtasks`, listed in `limitedTokenMeFields` too, and recorded in the v1 surface snapshot. It reports `complete` for an empty or unknown value, as `time_format` reports `system`. Turning `keep_open_subtasks` into a string was rejected: the v1 surface only grows. No write route is added: the REST collection writes exactly the fields it is sent, so a client that asks writes one `PATCH` per task.

## D5. Interface budget and size

No row of chrome above a list, task property, destination, scroll region or shortcut. One dialog and one changed control in Settings. No dependency; no effect on the image or on memory. The dialog can be a lazy chunk, so the first load gains only the check of the preference; `make bundle-budget` confirms it.

## Open questions

Each with what this proposal does now:

1. **Where nobody can be asked, should `ask` complete the subtasks or keep them?** Proposed: complete them, like an older client, so every client agrees. The consequence, stated plainly: with "Ask each time", the native screens, widgets and notification actions of the phone apps, and a visitor of a public link, keep completing the whole tree without a question. #3253 names the phone and the wall display as where a stray tap is cheapest, so the proposal does not cover that case there. The alternative: clients with this change keep the subtasks wherever they cannot ask, as with `keep`, and only clients without it complete them. That is the careful reading, since kept subtasks are one tick away from done and completed ones need Undo; its cost is that two versions of a client answer differently until all are updated, and that automation rules and `ot done` would change what they do for `ask`.
2. **Should the native screens ask in this change?** Proposed: no, later, once the web app's version has settled. It would close most of question 1.
3. **Is the `complete_subtasks` member of `GET /api/v1/me` wanted?** Proposed: yes.
