## Why

An amount habit adds a fixed step per check-in. For a habit whose amount changes every day ("Meditate, at least 5 minutes": 5 one day, 20 the next), that means several taps or the check button's menu and **Set amount…** (GitHub issue #2846, from a user who came from TickTick).

## What Changes

- A habit option, "Ask how much at each check-in", under the daily target in the habit form: the check button then opens the day's amount field, prefilled with the step, and adds what is typed.
- A new additive task field `habit_ask` (boolean), also in `create_tasks` and `update_tasks`.
- Widgets, notification actions and the server keep adding the step.

## Capabilities

### Modified Capabilities

- `habits`: the check button of an amount habit can ask how much.

## Impact

- `internal/sync/ops.go` (one additive field), `internal/agenttools/write_habits.go`.
- `web/src/app/habits`: the form, the amount dialog (Add mode), the check-in path, Today's strip.
