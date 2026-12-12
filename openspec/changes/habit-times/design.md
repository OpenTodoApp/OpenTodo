# Design

## Context

What the code does today, which the decisions below build on:

- **A habit is a recurring series** (`task.habit`). Each scheduled day is kept by a *day record*: an occurrence record of the series, marked done, `tiny` or skipped. Streaks, strength, the month and year grids, the server's numbers (`internal/habits`) and the tools read only day records, pinned by `web/src/lib/habits.vectors.json`.
- **Amount habits** have `habit_tally` rows, one per device and day, summed into the day's amount; the day record is written once the amount is reached, and a day with some amount and no record is *partial*, counting as tiny (`habit-targets` D2, D3).
- **Reminders on a habit** (`habits-complete`, #2459 / #2528): **Remind me at** sets the due time and a relative reminder `habitReminderId(task)`; **Another time** adds up to `MAX_REMIND_ALSO = 5` more, `habitExtraReminderId(task, n)`, at positive offsets from the due time, read back with `remindTimeOf` and `remindAlsoOf` (`web/src/lib/habitActions.ts`). A reminder's **Done** is `checkIn` (`shellActions.ts`): one step of an amount, or the day done.
- **On screen:** Today shows habits as one row of cards (`TodayStrip.tsx`, `today-habits-cards`) whose `DayMark` checks in, or adds a step and fills by share for an amount habit. The calendar draws a habit as one block per day at its due time (today's open series and the future projections of `series-occurrences`), with the occurrence menu (Open, Complete, Skip this day). The Habits screen and the phone use the same `DayMark`.
- **Push** (`internal/push/service.go`) fires a reminder at its time unless its task is completed, graduated or the reminder was dismissed for that firing; a reminder of a completed task is recorded as dismissed.
- **`internal/sync/ops.go`** holds the whole op `Schema`; it is over the 1,100-line cap under a named exception in `internal/codesize`, because the generated op-schema test parses `Schema` from this one file.

## Goals / Non-Goals

**Goals:** times separate from reminders; each time an instance that is checked in, done tiny, skipped or moved within its day on its own; the day kept only when every instance is done; reminders relative to the times and quiet for an instance that needs none; nothing changes for a habit with zero or one time, or for a habit saved before this change.

**Non-Goals:** moving an instance to another day; a reminder setting per time; nudges between times; instances in MCP, the habits route or `ot`; instances in slots or as Today task rows; changing what a day record is.

## Decisions

### D1. `habit_times`

A new synced task field `habit_times`: a sorted list of distinct `"HH:MM"` times, at most 6 (Remind me at plus `MAX_REMIND_ALSO`), plaintext like `due` (not content, so the server can read it on an encrypted account). When set, its first time is the habit's due time. `[]` (the default) means "not set" (D8). A habit with zero or one time behaves exactly as before; everything below applies from two times.

*Why a field and not the reminders:* a habit done several times a day needs its times whether or not it nudges, and a habit that nudges several times needs them not to be instances.

### D2. `habit_instance` entity

A new synced entity, beside `habit_tally`, never a task:

| field | |
|---|---|
| `series_id` | the habit (its lineage, as a day record) |
| `date` | the day |
| `time` | the set time it stands for, `"HH:MM"` |
| `moved_to` | `"HH:MM"` or null: the time it was moved to that day |
| `outcome` | `open`, `done`, `tiny` or `skipped` |
| `completed_at` | when it was done, tiny or skipped (Unix ms), or null |
| `created_at`, `deleted_at` | as `habit_tally` |

Its id is `NameID("habit-instance", series_id + ":" + date + ":" + time)`, the same on every device, so two devices checking in the same instance write the same row and converge by last-writer-wins per field. `series_id`, `date` and `time` never change after creation. It resolves to the habit's scope as a tally does (`habittally.go` pattern), and inherits sharing, export, trash and purge the same way. No field is content: an encrypted account keeps it plaintext, like a tally.

The entity goes into `Schema` in `internal/sync/ops.go`, under the file's existing size exception (the generated op-schema test reads `Schema` from that file only); the resolver goes into `internal/sync/habitinstance.go`. The op schema is regenerated.

*Why not a task:* every task with the habit's `series_id` is a day record to the numbers, and any other task row would leak into lists, search, counts, MCP and `ot`. *Why not a tally row:* see **Alternatives**.

### D3. A day's instances and its state

For a habit with two or more times, a day's instances are its set times; each has an instance row or not. An instance is *pending* without a row or with outcome `open` (moved), *done* with `done` or `tiny`, *skipped* with `skipped`.

- **Check in an instance:** write its row `done` (or `tiny`). When every set time of the day has a done instance, the day record is written in the same batch, `tiny` when any instance was tiny, else done; the habit then moves on as a check-in does. One Undo takes back both.
- **Skip an instance:** write it `skipped`. The day can no longer be kept; no day record is written, so the day ends missed. Skipping is how the person says "not this one"; the data model has no failed state.
- **Whole-day actions:** Skip this day, and Done, Tiny, Skipped and Clear on a past day, act on the whole day: the day record as now; Done and Tiny also write every instance done or tiny; Clear deletes the day's instance rows.
- **A whole-day check-in from elsewhere** (an older client, a script, `log_habit`, the tools) writes only the day record; a day with a done record reads as every instance done, as #2535 reads a done day as every step done.
- **Undo** of an instance check-in removes the instance row and, if it completed the day, the day record.
- **Edited times:** a row whose time is no longer a set time still counts for its day if done or moved, and is ignored for later days.
- **The strict day rule:** a partly done day reads as a share (done of set times) wherever it is drawn; once the day is over and not kept it is **missed** for streaks and strength. *Why:* a dose taken twice of three times is not the habit kept, and the server's numbers need no change, because a day without a record is already missed. #2535 proposes the opposite for steps (partial = tiny, as amounts); see Open questions.

An amount habit keeps its tally rules: its times only place its reminders and calendar blocks, its check-in adds a step, and no instance rows are written for it.

### D4. Moving an instance

Moving an instance (dragging its calendar block, or **Move to…** in the block's menu) writes its row with `moved_to` and outcome `open`, same day only. Undo, or moving it back to its set time, clears `moved_to`. Tomorrow's instance is at the set time again.

*Why same day only:* moving to another day would make an instance belong to two days' shares; skipping it says the same thing honestly.

### D5. Reminders

- **The setting.** The form's one **Remind** setting (off, at the time, 5, 10, 15 or 30 minutes before) writes one relative reminder per time with the existing fixed ids: the first at the due time's offset (`habitReminderId`), the others `habitExtraReminderId(task, n)` at offset `(time − due) − before`; removed times delete their rows. The setting is read back from those rows, so it needs no field, and an older client still reads them as #2459's reminders.
- **Done on a reminder** checks in the instance it stands for (the time it is n-th after the due time), instead of the whole day. On an amount habit it still adds a step.
- **Push stays quiet.** Before firing a habit's reminder for time *n* on a day, the push service looks up that day's instance row for the time; a done, tiny, skipped or moved instance is not fired, and the firing is recorded as dismissed, as a completed task's is. Nothing else in the push service changes.
- **A moved instance** gets a one-off absolute reminder written by the device in the same batch as the move: id `NameID("habit-instance-reminder", instanceId)`, at `moved_to − before`. It is deleted on move back, check-in or skip.

*Why the device writes the one-off reminder:* the push service only has to stay quiet, and a moved reminder fires on every device that already reads reminders, offline too.

### D6. Drawing

- **Today:** the habit's card stays one card (`today-habits-cards`). Its `DayMark` fills by the day's share and reads "1 of 3"; pressing it checks in the next pending instance (earliest time), named for it ("Check in Tablet at 13:00"); on a kept day it takes the last check-in back, as today.
- **Calendar:** a block per instance at its time (`moved_to` or set). Done ones stay as completed blocks, skipped ones struck through. A drag moves the instance (same day); the block's menu (Open, Complete, Skip) acts on that instance, plus Skip this day for the whole day. Future days project a block per set time.
- **Habits screen and habit page:** a partly done day is the share-filled `DayMark` with "2 of 3", pending today and missed after. Today's mark acts on the next instance; earlier days' menus act on the whole day (D3).
- **Phone:** the same marks on `PhoneHabits` rows and the habit's page.

Interface budget (`docs/interface-guide.md`): no new row of chrome, no new task property, no new sidebar destination, no new scroll region, no new shortcut. The form replaces two fields with two.

### D7. The form

**Remind me at** and **Another time** become **Times** (add, edit, remove; sorted; distinct; at most 6) and **Remind** (D5). With two or more times, a one-line hint under Times says each time is checked in on its own. No time keeps the part-of-the-day and anytime choices. Saving writes `habit_times`, the due time (the first time) and the reminder rows in one batch with one Undo.

### D8. Old habits and migration

No migration. A habit without `habit_times` keeps today's meaning: one check-in keeps the day, and its extra times are #2459's reminders. The form opens it with Times prefilled from its reminders (`remindTimeOf` + `remindAlsoOf`) and Remind "at the time"; saving the form writes `habit_times` and from then on its times are instances. An older device that knows no `habit_times` keeps showing the first time and the same reminders, and its whole-day check-in reads as every instance done (D3).

*Why not read old reminder times as instances:* a habit done once a day with three nudges would silently need three check-ins and lose its streak.

### D9. Server

`internal/sync`: the field and the entity (D1, D2) and its resolver. `internal/push`: the instance check (D5). `internal/habits`: unchanged under the strict rule (it reads day records). MCP, the habits route and `ot`: unchanged.

## Alternatives

### A1. Instance marks as `habit_tally` rows (shared with #2535)

#2535 stores a day's checked step as a `habit_tally` row with a new `step` field, id `NameID(series:date:step:<id>)`, `count` 1 or 0, and rejects a new entity because `ops.go` has no room and the tally plumbing (scope, sharing, export, trash, purge) already exists. The same could hold instances: a tally row with `time` (the set time), `moved_to` and `outcome`, id `NameID(series:date:time:<HH:MM>)`.

- **For:** one mechanism for "a part of a habit's day" (steps and times), no new entity, the resolver and plumbing reused; a later habit with both steps and times needs one model.
- **Against:** a tally is a count summed per device; an instance is a state (open, done, tiny, skipped) with a time and a move. Three of its four fields would be meaningless on an amount tally and the step marks, every reader of tallies must filter by kind, and the day's amount must skip rows with a `time` as it skips rows with a `step`. `count` 1/0 cannot say tiny or skipped, so `outcome` is needed anyway.

### A2. A new `habit_instance` entity (this proposal)

- **For:** each field means one thing; tallies keep meaning "an amount"; the resolver is a copy of `habittally.go` with a different key.
- **Against:** a few more schema lines in `ops.go` (under its exception) and one more entity in export, trash and purge.

**Recommendation:** A2 for times, but the choice should be made once for both proposals. If the maintainer prefers A1, `habit_tally` gains `time`, `moved_to` and `outcome` beside #2535's `step`, and nothing else in this design changes.

### A3. Instances as tasks, or as reminder state

Rejected. Tasks leak into every task surface (D2). Reminder state would tie a time to a nudge, which is the problem this change solves, and a habit without reminders would have no instances.

## Data model impact

- `task.habit_times`: additive, `[]` by default, plaintext, last-writer-wins.
- `habit_instance`: a new entity, additive; no op field renamed or removed.
- Reminders: same ids and meaning as #2459; one new derived id for a moved instance's one-off reminder.
- Dexie: one version for the `habitInstances` table.
- Size: no dependency; the instance logic is a small pure module loaded with Habits. Runtime memory: one row per habit, day and time actually touched.

## Offline and convergence

Every write is an op, offline first. Two devices checking in the same instance write the same id; last writer wins per field, so a check-in and a skip of the same instance converge on the later one. The day record is written by whichever device completes the last instance; the record's derived id makes two such writes one record. A move and a check-in of the same instance on two devices converge to the later `outcome`, keeping `moved_to`.

## Risks / Trade-offs

- **Two proposals, two mechanisms.** If #2535 and this change both land with different storage, a habit's day has two kinds of part. Mitigation: A1/A2 asked of the maintainer before either is applied.
- **Strict versus forgiving.** The strict rule is harsher than amounts and #2535. Mitigation: it is a single rule in `habits.ts` and the vectors; switching to partial = tiny later means the server's numbers must read instance rows (they carry no content, so encrypted accounts still work).
- **Editing times mid-day.** Today's rows keep their old times (D3), which can briefly show an extra instance; the next day is clean.
- **Older clients.** An older client checks in the whole day and fires every reminder; the next sync shows every instance done. It cannot check in one instance.
- **Reminder count.** Up to six reminders a day per habit, as #2459 already allows; the one-off reminder of a moved instance adds at most one per moved instance.

## Open questions for the maintainer

1. One mechanism for parts of a habit's day: tally rows with fields (A1, as #2535) or a new entity (A2, recommended here)?
2. Partly done day: missed (this proposal) or tiny (#2535, amounts)? Recommend one rule for steps and times.
3. Should saving an old habit's form turn its reminder times into instances (D8), or should Times start with the due time only and keep extra reminders as nudges until the person adds times?
4. Follow-ups worth planning: instances in `get_habit` / `log_habit` / `ot`, per-instance Today rows, and an instance in a calendar slot.
