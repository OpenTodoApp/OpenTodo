# Habit times

## Why

A habit's times and its reminders are one thing today. **Remind me at** sets the due time and a reminder, and **Another time** adds up to five more reminders the same day (#2459, shipped in #2528). A reminder's **Done** is the habit's check-in.

That works for an amount habit: each Done adds a step, and the day is kept when the amount is reached. It does not work for a plain habit done several times a day, such as taking a tablet morning, noon and night:

- One check-in keeps the whole day, so the noon and night doses are not tracked.
- The habit is one block in the calendar and one card in Today, at its first time only.
- A time cannot be moved for one day ("later today") without editing the habit.
- A habit done several times a day without nudges cannot say so: its times exist only as reminders.

A habit done once a day with a few nudges must keep working as it does now.

## What Changes

A habit gets **times**: one or more times of the day, each an *instance* of that day. Reminders become one setting relative to those times.

- **Times in the form.** **Remind me at** and **Another time** become **Times** (up to six) and **Remind** (off, at the time, or 5, 10, 15 or 30 minutes before). One synced task field, `habit_times`.
- **Zero or one time behaves as now.** Everything below applies from two times.
- **Each instance on its own.** With two or more times, each instance is checked in, done tiny or skipped on its own. A new synced entity, `habit_instance`, holds one row per habit, day and time, with a derived id so devices converge.
- **The day.** The day is kept when every instance is done, as tiny when any was tiny. A skipped instance means the day is not kept. **Skip this day** still excuses the whole day. A partly done day shows its share ("2 of 3") and, in this proposal, counts as missed once it is over (see Open questions: #2535 proposes partial = tiny for steps).
- **Moving an instance.** An instance can be moved to another time of its own day, for that day only, from its calendar block.
- **On screen.** Today's habit card fills by the day's share and checks in the next pending instance. The calendar draws a block per instance. The Habits screen and the phone draw a partly done day as a share-filled mark.
- **Reminders.** A reminder's **Done** checks in its own instance. Push stays quiet for an instance that is done, skipped or moved. The device writes a one-off reminder at a moved instance's new time.
- **Old habits are unchanged.** A habit without `habit_times` keeps today's meaning: one check-in keeps the day and its extra times are reminders. The form offers its reminder times as Times; saving makes them instances.

Not **BREAKING**: one additive task field, one new synced entity, no new route, no environment variable, no change to the op log format. A client that does not know `habit_times` shows the habit with its first time and its reminders, and its check-in keeps the day.

## Related work

- **#2459 / #2528 (shipped):** more reminder times a day. This change keeps its reminder ids and meaning, and changes only what a plain habit's later times mean once Times are saved.
- **#2535 (draft proposal, `multi-step-habits`, #2462):** steps checked one by one, the last step checking the day in the same batch, a ring filled by share that checks the next open step, a whole-day check-in read as every step done. It is a close sibling: a habit with times is a habit whose "steps" are times of the day. #2535 stores a day's step marks as `habit_tally` rows with a new `step` field and rejects a new entity. This proposal argues for a `habit_instance` entity instead, because an instance needs a time, a `moved_to` and an outcome (done, tiny, skipped), not just a count. The design weighs both under **Alternatives**. **The two proposals should share one mechanism**; the maintainer is asked which (Open questions).

## Out of scope

- MCP tools, the habits route and `ot` (they keep reporting days, not instances). A follow-up can add `instances` to `get_habit` and an `instance` to `log_habit`, as #2535 does for `step`.
- Moving an instance to another day.
- A reminder setting per time, and nudges between times.
- Per-instance rows in Today's task list, and putting an instance in a calendar slot (`calendar-slots`). Both are natural follow-ups once instances exist.
- Times on an amount habit beyond placing its reminders: an amount habit keeps its tally rules.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: habit times, instances and the day they make, moving an instance, reminders relative to times, instances on screen; "More reminder times a day" becomes Times and Remind.

## Impact

- **Server:** `internal/sync/ops.go` (the `habit_times` field and the `habit_instance` entity, under the file's existing size exception), `internal/sync/habitinstance.go` (the resolver, after `habittally.go`), the regenerated op schema, `internal/push` (the instance check before firing). `internal/habits` is unchanged (it reads day records).
- **Web:** `web/src/lib/types.ts`, `db.ts` (a `habitInstances` table, one Dexie version), `habitActions.ts` (Times, Remind, instance actions), `habits.ts` (the day's share), a new pure `habitInstances.ts`, `web/src/app/habits/{HabitForm,TodayStrip,DayMark}.tsx`, the calendar's habit block and its menu, `web/src/phone/screens/PhoneHabits.tsx`, `shellActions.ts` (a reminder's Done).
- **Docs:** `docs/habits.md`, `docs/habit-days.md`, `docs/sync.md` (the new entity), the message catalogs.
- **Size:** no dependency; the new code loads with Habits.

## Roadmap

Adds a row to the "Habits area" of `ROADMAP.md`, after `today-habits-cards`. Refs #2459.
