# Proposal

## Why

A habit is one check-in a day (`habits`). Many routines are a few small actions that together make the habit: "Take care of the dishwasher" is unload the plates, unload the cutlery, clean the filter and load the dirty dishes. Today the user either keeps those actions in their head or splits them into four habits with four streaks, which is the opposite of what the habit means. Issue [#2462](https://github.com/OpenTodoApp/OpenTodo/issues/2462) asks for steps that are checked off one by one, a habit that is done once every step is, progress visible at a glance, steps that reset with the schedule and can be reordered. Seeing "2 of 4" instead of an empty ring also acknowledges progress on a hard day, which is what the tiny version and partial amounts already do.

## What Changes

- **Steps on a habit.** The habit form gets **Steps**: an ordered list of short lines, added, renamed, removed and reordered in the form. A habit with steps is a *multi-step habit*. Up to 20 steps.
- **Check off a step.** Each day starts with every step open (no reset job: the day's marks belong to that day). A step is checked or unchecked on its own, in any order, from the habit's page; the day's mark (the ring in Today, the Habits screen and the phone) checks off the next open step in order, as it adds one step to an amount habit.
- **Done when every step is.** Checking the last open step checks the day in, in the same batch, exactly as a check-in does. Unchecking a step of a done day takes the check-in back. Checking the habit in as a whole (Check in, `Space`, a reminder's **Done**, a script) still works and reads as every step done.
- **Progress at a glance.** The day's mark fills by its share of steps, like an amount habit; the measure reads "2 of 4". A day with some steps checked and no check-in is a **partial** day and counts like the tiny version, as a partial amount does.
- **Tools and routes.** `get_habit`, `list_habits` and the habits route carry the steps and each day's checked steps; `log_habit`, `POST /api/v1/habits/{id}/log` and `ot habits log --step` check or clear one step.
- **Sync.** One additive task field, `habit_steps` (content, encrypted as one value on encrypted accounts), and one additive field on the existing `habit_tally` entity, `step`, so a day's step is a row with a derived id that two devices converge on.

Not **BREAKING**: two additive fields, no new entity, no new route, no environment variable, no change to the op log format. A client that does not know steps shows the habit as a plain habit, and its check-in still checks the day in.

## Out of scope

- **Per-habit display modes** (compact, expanded, expandable) and checking any step from inside Today's card. Today shows the progress ring; the habit's page is the expanded view. See design Open Questions.
- **Steps on an amount habit.** A habit has an amount or steps, not both.
- **Per-step reminders, durations, notes, timers or schedules** (a step on some days only). Steps are lines of text.
- **Per-step statistics** (which step you skip most). Numbers stay per day.
- **Sequential steps** that unlock one at a time; any order is allowed.
- **Steps in routines' Log a habit step and in the assistant's Start a habit skill.** They keep logging the whole day.
- **Turning subtasks or a note's check-list into steps.** A later change can add it next to Make habits.
- **Native widgets.** There is no habit widget today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: steps on a habit, checking a step, partial days from steps, steps in the numbers, tools, route and CLI, and steps on screen.

## Impact

- `internal/sync/ops.go` (two field lines; the file stays within its 1100-line cap), `internal/sync/kinds.go` (a `kHabitSteps` kind), `internal/sync/habittally.go` (the step key), regenerated op schema and e2ee content fields.
- `internal/habits` and `web/src/lib/habits.ts` with new shared vectors; `internal/agenttools` (`read_habits.go`, `write_habits.go`), `internal/httpapi/habits.go`, `cmd/ot` habits.
- `web/src/app/habits/HabitForm.tsx`, the habit page, the Habits screen, Today's cards, `web/src/phone/screens/PhoneHabits.tsx`, `web/src/lib/habitActions.ts`.
- Docs: `docs/habits.md`, `docs/habit-days.md`, `docs/habits-elsewhere.md`, `docs/api.md`, `docs/e2ee.md`; the Academy's running-habit idea (website repository).
- Depends on [#2528](https://github.com/OpenTodoApp/OpenTodo/pull/2528) (more reminder times, **Done** checks in) for the reminder behaviour.

## Roadmap

Adds a row to the "Habits area" of `ROADMAP.md`, after `today-habits-cards`.
