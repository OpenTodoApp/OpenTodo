# Proposal

## Why

The nightly benchmark failed on most nights in December on desktop and phone-profile timings alone, with no change to the code that explained them ([#2326](https://github.com/OpenTodoApp/OpenTodo/issues/2326)): completing a task in the phone profile read 216 to 568 ms against 200, a note search keystroke 716 ms against 150 one night and passed the next. The browser budgets are absolute milliseconds on whatever runner the nightly job gets, as the server's were before `perf-relative-budgets`. A budget tight enough to catch a regression fails on a slow runner.

The decision on #2326 (also for #3077): the desktop and phone budgets move to runner-relative limits like the server's.

## What Changes

- **A browser reference workload, timed in every run.** Fixed work of the kind the app does in a browser: 2,000 task-like rows built, sorted, searched and round-tripped through JSON, then drawn as a list and laid out. It runs on a blank page of the run's browser, with the profile's CPU throttling, before the app loads. Its code never changes with the app.
- **Every desktop and phone time limit (ms or s) becomes relative.** The limit is multiplied by the median of the setting's reference samples over that setting's baseline in `budgets.json`.
- **The absolute limit × 1.5 stays as a backstop on any runner**, so a regression of the size #2326 is meant to catch (the first sync three to four times slower) fails on any runner.
- **Memory and sizes stay absolute**, as on the server.
- **The alert names both limits**, as the server's: "…, budget 200 ms (230 ms on this runner)".
- **No limit changes.** Until a setting has a baseline its limits stay absolute: this change's own perf run measures the reference on the CI runner and sets the baselines.

Out of scope:
- Changing any limit, or the server's reference.
- The reference devices (`device-android`, `device-ios`), measured by hand.

Advances the ROADMAP item `performance-10k` ("Budgets and tests for 10,000 tasks, on phones too"). Refs #2326.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `performance-budgets`: desktop and phone-profile time budgets are relative to a browser reference workload timed in the same run, with an absolute backstop.

## Impact

- `scripts/perf/reference.mjs` (new), `scripts/perf/budgets.mjs` (the verdict), `scripts/perf/run.mjs` (the reference is timed in each session) and `scripts/perf/budgets.test.mjs`.
- `scripts/perf/budgets.json` (`browserReference`) and `docs/performance.md`.
- No app or server code, no dependency, no new environment variable. About 1 s per desktop run and 3 s per phone run.
