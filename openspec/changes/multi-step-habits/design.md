# Design

## Context

See proposal.md (Why). The current state that shapes the approach:

- **A habit is a recurring series** (`task.habit`) whose days are **occurrence records** with a derived id, written when a day is checked in, tiny or skipped. Kept, strength and streaks are computed from the rule and the records alone, on every device and on the server, pinned by `web/src/lib/habits.vectors.json` (`habits` "Habit numbers on the server").
- **Amount habits already have partial days** (`habit-targets` D2, D3). A partial day has no record yet, so its progress lives in `habit_tally` rows that name the series and the day; reaching the goal writes the record in the same batch, falling below it takes the record back. A partial day counts as tiny.
- **Sync is last-writer-wins per field**, with name-based ids so two offline devices create the same row (`internal/ids.NameID`).
- **End-to-end encryption** encrypts the fields `Schema` marks `Content`; an object value (`origin`, `location`) is encrypted whole into one ciphertext string, and the server never needs content to compute habit numbers.
- **`internal/sync/ops.go` is at 1097 lines of an 1100-line cap**, and its `Schema` is additive only.
- **Reminders on a habit** are the form's Remind me at (habits-complete D6) and, from #2528, up to five later times, with **Done** on a reminder checking the habit in.

## Goals / Non-Goals

**Goals:**
- The smallest model that gives steps, any-order checking, automatic completion, a daily reset and reordering.
- The same numbers on every device and the server, with no content needed, so encrypted accounts keep working.
- Nothing new for a habit without steps; nothing breaks for a client that does not know steps.

**Non-Goals:** see proposal.md, Out of scope.

## Decisions

### D1. Steps are one ordered list field on the habit

`task.habit_steps`: an ordered list of at most 20 `{id, text}` objects, `text` one line of 1 to 140 characters, `id` a short random id unique in the list, written by the device that adds the step. One whole value, last writer wins, `Content: true`, so an encrypted account encrypts the list into one ciphertext string as it does `origin`. A new kind `kHabitSteps` checks the shape (or accepts the ciphertext string). `[]` (the default) is a habit without steps. Occurrence records copy series fields today; they copy `habit_steps` harmlessly, like `habit_tiny`, and nothing reads it from a record.

Reordering, renaming, adding and removing all rewrite the list in the form's one batch, with one Undo.

- **Alternative: steps as subtasks of the series.** Rejected: subtasks are tasks with their own completion, dates, lists, search results and Today rows; a series' subtasks would need copying or resetting on every occurrence, and the habit would leak into every task surface the Habits switch promises to hide.
- **Alternative: a new `habit_step` entity per step.** Rejected: a new entity needs its own scope, sharing, export, trash and purge wiring for what is a short list of lines edited in one form, and `ops.go` has no room for it.
- **Alternative: plaintext step ids in order plus a `steps.<id>` content family for the text** (like custom fields' `fields.<id>`). Better merging (two devices renaming different steps both win) and the server could count steps on an encrypted account, but it adds a field family every reader folds, for a list edited by one person in one form. Recorded as the path if the whole-value list proves too coarse.
- **Alternative: the checklist in the habit's note.** Rejected: the note is the why of the habit; parsing it for structure is fragile and needs the content on the server.

### D2. A day's checked step is a `habit_tally` row with a step

`habit_tally` gains one additive field, `step` (a step id, `""` by default). A **step mark** is a tally with `step` set: id `NameID(series_id + ":" + date + ":step:" + step)`, `device` `""`, `count` 1 when checked and 0 when unchecked. Unlike an amount tally it is one row per step and day shared by every device, so a check and an uncheck are ordinary last-writer-wins writes of `count` and two devices converge on the latest. `series_id`, `date` and `step` never change after creation (the resolver's key grows from three to four fields). It inherits everything a tally already has: the series' scope and sharing, export, trash, purge, and plaintext on encrypted accounts (a step id and a count are not content).

The day's amount (`habit-targets` D2) sums only tallies without a step, so amount habits are untouched.

There is no reset: marks belong to a day, so tomorrow starts with every step open, whatever the rule (daily, weekly, a target).

- **Alternative: a new entity `habit_step_mark`.** Rejected: it would duplicate `habittally.go` line for line and cost the schema lines `ops.go` does not have.
- **Alternative: the checked step ids as a list on the occurrence record.** Rejected: the record does not exist before the day is done (the same reason tallies exist), and a whole-list register loses one of two steps checked on two offline devices.
- **Alternative: per-device step tallies summed like amounts.** Rejected: an uncheck on another device than the check cannot be expressed without negative counts.

### D3. The record decides the day; marks only make it partial

- A day with a done, tiny or skipped record reads as before. A **done** day reads as every step checked, whatever its marks say, so a whole-day check-in (Check in, `Space`, **Done** on a reminder, a script, an older client) needs no marks.
- **Checking a step** writes its mark; if that leaves every current step checked, the same batch checks the day in exactly as a check-in does (today's occurrence completes and the series moves on; an earlier day writes its record). One Undo takes back both.
- **Unchecking a step** of a done day takes the check-in back (as Subtract does on an amount habit) and, in the same batch, writes marks for the other current steps, so the day reads "3 of 4" and not "0 of 4".
- A day with no record and at least one live mark (`count` 1) is **partial**: it counts as tiny for kept, strength and streaks, exactly as a partial amount (`habit-targets` D3). Any live mark counts, also of a step since removed, so the server decides partial without reading the encrypted list, and devices use the same rule (shared vectors).
- The day's **share** on screen is the current steps with a live mark, over the number of current steps; a done day is full.
- Editing the steps never rewrites a day: a day done before a step was added stays done; a step added today starts open, so today, if not yet done, now needs it too.

- **Alternative: a partial day is just pending (does not count).** Rejected: it would make a four-step habit harsher than an amount habit, against the forgiving measure, and the issue asks for partial progress to be acknowledged.
- **Alternative: recompute "done" from the marks, with no record.** Rejected: every reader of records (Completed, history, CalDAV, the server numbers) would need the steps list, which is content.

### D4. Steps, amounts, targets, the tiny version and reminders

- **Amount**: a habit has steps or an amount. The form offers one or the other; when concurrent edits leave both (`habit_amount > 0` and steps), the amount wins and the steps are not shown or counted until the amount is removed. This keeps one meaning for the ring.
- **Target** (times per week or month): allowed. A day done through its steps counts toward the period like any check-in; partial days count as tiny toward the period as amounts do.
- **Tiny version**: allowed and unchanged; logging it writes the tiny record and leaves the marks.
- **Skip this day**: unchanged, a skipped record.
- **Reminders**: Remind me at and the later times (#2528) are unchanged. **Done** on a reminder checks the whole day in (D3: every step reads done). On an amount habit Done adds one step; for a multi-step habit "next step" was considered and rejected, because a single reminder's Done would then leave the habit incomplete. See Open Questions.

### D5. Tools, route and CLI

- `list_habits`, `get_habit`, `GET /api/v1/habits` and `GET /api/v1/habits/{id}` carry `steps` (`[{id, text}]`, text as untrusted text; `null` with `encrypted: true` when the server holds ciphertext, as titles do) and, per day, `steps_done` (the ids with a live mark).
- `log_habit` and `POST /api/v1/habits/{id}/log` accept `step` (a step id, or its text matched case-insensitively) with `state` `done` (the default with `step`) or `clear`, and answer the updated habit. Errors: 400 `invalid_input` naming `step` for a habit without steps or a step it does not have, or for `step` with `amount`; 409 `encryption_enabled` for `step` on an end-to-end encrypted account (the server cannot read the list to know which step or whether it was the last one; `state` alone still works there). Authentication and scopes are those of the existing route: 401, 403 `insufficient_scope`, 404 `not_found`.
- `create_tasks` and `update_tasks` accept `habit_steps` as a list of strings (ids are generated) or of `{id, text}` (ids kept), at most 20.
- `ot habits log <habit> --step <text|id> [--clear]`; `ot habits show` lists today's steps with their marks.
- No new route, so nothing changes in `internal/httpapi/policy.go` or the demo list.

### D6. On screen, minimal

The bar: no new row, chip or setting. The habit gains one list where it is edited and one where it is checked.

- **Habit form**: **Steps** in the form's Add menu ("Show what is set, offer what is not"); once added, one text row per step with a drag handle and a remove button, and an empty row that adds the next on `Enter`. Reorder by drag, or with Alt+Up and Alt+Down on a step's focused drag handle (a button, not the text field), the keys `manual-ordering` "Keyboard moves" already registers (no new shortcut). Choosing Steps hides Amount in How often, and the reverse.
- **Habit page**: today's steps as a checklist under **Check in**, each a checkbox with its text; any order. It is the "expanded view" of the issue. A past day chosen in the month shows its marks read-only beside its state (editing a past day stays whole-day: done, tiny, skipped, clear).
- **Day mark everywhere** (Today's cards, the week board, the phone's rows and rings): filled by the share, as an amount habit; the measure reads "2 of 4". Pressing it checks the next open step in list order, named for it ("Check off Unload cutlery"); pressing it on a done day takes the check-in back, as today. The card and row otherwise look exactly as now.
- **Phone**: the same mark and the same checklist on the habit's page sheet; drag handles in the form are thumb-sized. Nothing else changes in `habits-phone`.

Interface budget: no change to chrome above a list (0 new rows), no new task property shown by default (steps live on the habit's page, not in task rows), no new sidebar destination, no new scroll region (the checklist scrolls with the habit page), no new shortcut (reordering reuses the registered manual-ordering keys). Strings: about six new, in every catalogue.

### D7. Sync, offline and migration

- Every write is an op through `mutate()` on the device and `ApplyStrict` on the server; all of it works offline and converges: the list by last-writer-wins on one field, a step's mark by last-writer-wins on one derived row, the day's record by its derived id as today.
- **Schema**: `task.habit_steps` and `habit_tally.step`, two field lines with their comment folded into the existing habit-targets comments, keeping `ops.go` at or under 1100 lines; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` (which also regenerates `internal/e2ee/contentfields.go`).
- **Encryption**: `habit_steps` joins the content fields (the generated list and the table in `docs/e2ee.md`); the re-write job and Purge plaintext history pick it up because they read the generated list. Marks stay plaintext.
- **Migration**: none. Existing habits have `[]` steps and read exactly as before; existing tallies have `step` `""` and stay amount tallies.
- **Older clients** ignore both fields: they show a plain habit, their check-in writes the record and every device then reads the day as done.

### D8. Size

No dependency. No change to image size or runtime memory beyond a few rows per habit day; the web bundle grows by the form rows and the checklist, inside `web/bundle-budget.json`.

## Risks / Trade-offs

- **Two devices edit the step list offline** → one list wins whole (a step added on the other device is lost). Acceptable for a list one person edits in a form; the alternative in D1 is the way out.
- **A step removed from the list keeps its old marks** → they still make a day partial (D3) though the share ignores them. Chosen so the server never needs the encrypted list; the case is a day on which a checked step was deleted.
- **Encrypted accounts cannot log one step by script or assistant** → 409 `encryption_enabled` and the whole-day log still works. The device relay could resolve steps later.
- **`ops.go` cap** → two lines of three left; the next field there needs the split the cap is asking for.

## Open Questions

1. **Steps inside Today's card.** The issue asks for compact, expanded and expandable views, per habit. This design keeps one compact card whose ring checks the next step, and the habit's page as the expanded view. Is a per-habit "show steps in Today" wanted in this change, or later after feedback?
2. **A reminder's Done** checks the whole day (D4). Should it check the next step instead, like an amount habit's step?
3. **Partial counts as tiny** (D3), as amounts do. Should a multi-step habit be stricter (only all steps count)?
4. **Steps on target habits** are allowed (D4). Keep, or limit steps to habits with a day schedule for a simpler first version?
