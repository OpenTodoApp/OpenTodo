# Flowtime break ratio

## Why

Flowtime counts work up without a limit, but its break was the fixed Pomodoro short break, whatever the work done. People who use Flowtime want a break in proportion to the work, with the ratio their own (GitHub issue #2130).

## What Changes

- Focus settings offer **Flowtime break**, 1:1 to 1:6 (1:5 by default) while the mode is Flowtime, stored as the synced `user_prefs.focus_flow_ratio`.
- In Flowtime a break lasts the work just done divided by the ratio, rounded to minutes, at least one: from `b`, from Take a break in the done state and from the break reminder.

Not **BREAKING**: one additive preference. Flowtime breaks become proportional for everyone, at 1:5 by default.

Out of scope: keeping a Flowtime session running when the next task starts (the issue's second request); it interacts with per-task time entries and needs its own design.

ROADMAP: not on the roadmap; GitHub issue #2130.

## Capabilities

### Modified Capabilities

- `focus-mode`: ADDED "Flowtime break ratio"; MODIFIED the break reminder's "Take a break" to run the Flowtime break.
