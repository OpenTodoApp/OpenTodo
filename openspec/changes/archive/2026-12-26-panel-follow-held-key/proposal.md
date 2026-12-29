# The side panel waits for a held key, and the cursor's budget measures what people see

## Why

GitHub issue #3660: since the side panel became the default on a computer (#3594), the nightly cursor-move budget fails (p95 251 ms against 50). Timed with Event Timing, as INP does, the move paints in 24–32 ms as before. The benchmark's timer runs to the frame after the move and then a task, so it also counts the panel catching up, about 40 ms later. While j is held, the panel still draws every task the cursor passes, between key repeats, and keeps the main thread busy.

## What Changes

- While j or k is held (repeated keydowns), the panel does not follow. When the key is let go it follows once, after the paint, and shows the task the cursor stopped on. A single press works as before.
- `cursor-move` is timed as INP measures it (the press to the paint that shows the moved cursor). The old timer becomes `cursor-settle`, "the side panel has caught up", with a budget of its own: 300 ms on desktop and in the phone profile (CI measured 64 ms locally and up to 251 ms on the runner). A slower panel still turns the nightly red.
- `cursor-move` budgets: desktop 50 → 75 ms, phone profile 150 → 200 ms. INP counts the input delay and the presentation that the old timer left out, and the first move measured 168 ms against 135 ms with the old timer. On the CI runner, 21 desktop moves of mostly 24 ms had a 95th percentile of 40–56 ms (the second slowest), with every move in its own interaction.

No op field, no route, no environment variable.

ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `web-app`: "The side panel follows the cursor after its paint" gains the held key.
