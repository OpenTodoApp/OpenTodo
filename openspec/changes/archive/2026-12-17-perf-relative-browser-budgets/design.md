# Design

## Context

- `scripts/perf/run.mjs` runs a session five times per setting (desktop; phone: 4× CPU throttling, 412×915) and `evaluate()` (`budgets.mjs`) compares each metric's median with `limits.<setting>`.
- `perf-relative-budgets` made the server's time limits relative to a reference workload timed in the same run (`internal/perf`), with `limit × 1.5` as a backstop. Its proposal left the browser budgets out: "they need a browser reference of their own".
- #2326 shows the browser budgets failing on runner noise: phone `complete-task` 216–568 ms against 200, `cursor-move` 158–161 against 150, desktop `note-references` 217–280 against 200, a phone `notes-search` of 716 ms one night and green the next.

## Goals / Non-Goals

**Goals:**
- A desktop or phone time budget means the same on every runner.
- A real regression still fails on a fast or a slow runner.
- The same rule as the server's, so one explanation covers both.

**Non-Goals:**
- Changing a limit.
- Making the reference look like any one screen.

## Decisions

### D1. The browser reference workload, timed in every run

`scripts/perf/reference.mjs` holds one function that runs in the page: 2,000 rows from a fixed seed (title, position, a due date on some, a label on some), sorted by due date and position, searched by text, through `JSON.stringify` and `JSON.parse`, then drawn as a `<ul>` of 2,000 `<li>` with spans and laid out (`getBoundingClientRect`). A sample is the median of 15 rounds.

Each session times it once, on its own page after the CPU throttling is set and before the first navigation: the same browser, throttling and runner state as the metrics after it, never while they are measured, and nothing of the app loaded. The notes session does the same. The report shows the median as `reported.browser-reference`, and the scale.

Considered and dropped:
- **The server's reference:** it times Go and SQLite. Rendering and the browser's JavaScript can be slow on a runner whose Go is fast (a busy GPU process, a throttled renderer).
- **One of the app's own screens:** the reference would move with the app, and a regression would scale its own limit.
- **A pure JavaScript loop:** it misses style and layout, a large part of every interaction budget.

### D2. Relative limits, per setting

`budgets.json` gains:

```json
"browserReference": { "baselines": { "desktop": <ms>, "phone": <ms> }, "backstop": 1.5, "units": ["ms", "s"] }
```

The phone profile's throttling slows the reference too, so each setting has its own baseline. For a metric of a setting with a baseline, in one of those units:

- `scale = median(reference samples of the setting) / baseline`;
- the limit on this runner is `min(limit × scale, limit × backstop)`.

A faster runner gets a lower limit. A setting without a baseline, or a run without a reference sample, keeps absolute limits. The baselines are the reference's medians on the CI runner of this change's perf run, recorded in the file's `$comment` and the pull request. A change to the reference's code resets them in the same pull request.

### D3. The backstop

`limit × 1.5`, as on the server. The runs in #2326 that a runner explains sit within 1.5 times the limit (phone `complete-task` 216–296 ms against 200, `cursor-move` 161 against 150, desktop `note-references` 217–280 against 200); the 568 ms completion and the 716 ms keystroke stay failures on any runner, as they should be until someone has looked at them.

### D4. The alert

As the server's: the published limit and the one on this runner, "complete a task in the 2,000-row list, p95, phone, 320 ms, budget 200 ms (300 ms on this runner)". `failures.mjs` prints it unchanged.

## Data model, size

No app or server change, no dependency. Each session runs the reference once: about 0.5 s on desktop and 2 s in the phone profile.

## Interface budget

No screen changes.

## Risks / Trade-offs

- **The reference and the app may not slow down together** on a runner slow at something else, such as IndexedDB's disk or the network stack. The backstop bounds what that can hide.
- **A noisy reference moves every limit.** The sample is the median of 15 rounds, and the scale uses the median of five runs' samples, as the metrics do.
