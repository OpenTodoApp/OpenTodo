# Spec Delta

## MODIFIED Requirements

### Requirement: Nightly time benchmark
A nightly workflow SHALL build the server, generate the fixture, and measure every desktop, phone-profile and server budget five times, failing when a median exceeds its budget and reporting the failure through the nightly alert with the metric, the median and the budget. Each server run SHALL also time a fixed reference workload of the same kind as the server's work (SQLite reads through the server's driver and the JSON of their rows), and each desktop and phone-profile run a fixed browser reference workload of the same kind as the app's work in a browser (rows built, sorted, searched and encoded as JSON, then drawn as a list and laid out), timed on a page of the same browser with the same CPU throttling before the app loads; the code and data of both references SHALL NOT change with the app. A budget in milliseconds or seconds SHALL be relative to the runner: the limit SHALL be multiplied by the median of the setting's reference workload in that benchmark over the setting's baseline in `scripts/perf/budgets.json`, and SHALL NOT exceed the published limit times the backstop in that file (1.5), so a regression cannot hide behind a slow runner. Memory and size budgets SHALL stay absolute. Without a reference measurement or a baseline for the setting the limits SHALL be absolute. The alert of a relative budget SHALL name the published limit and the limit on that runner. `make perf` SHALL run the same benchmark locally. The app SHALL expose its measurement points only as entries in the browser's own performance timeline and SHALL NOT send them anywhere.

#### Scenario: Slower first sync
- **WHEN** a merged change makes the desktop first sync take a median of 41 s on a runner where the browser reference matches its baseline
- **THEN** the nightly benchmark fails and the alert names "first sync, desktop, 41 s, budget 30 s (30 s on this runner)"

#### Scenario: A slower runner
- **WHEN** the reference workload takes 25 % longer than its baseline and listing the 2,000-task project takes a median of 200 ms against a 170 ms budget
- **THEN** that budget is 212.5 ms on this runner and the benchmark passes

#### Scenario: A slower runner in the phone profile
- **WHEN** the browser reference takes 25 % longer than its phone baseline and completing a task in the 2,000-row list takes a p95 median of 240 ms against a 200 ms budget
- **THEN** that budget is 250 ms on this runner and the benchmark passes

#### Scenario: A regression on a slow runner
- **WHEN** the reference workload takes twice its baseline and listing the 2,000-task project takes a median of 300 ms
- **THEN** the budget on this runner is capped at 255 ms (170 × 1.5), and the alert names "REST list of the 2,000-task project, p95, server, 300 ms, budget 170 ms (255 ms on this runner)"

#### Scenario: A browser regression on a slow runner
- **WHEN** the browser reference takes twice its desktop baseline and the desktop first sync takes a median of 50 s
- **THEN** the budget on this runner is capped at 45 s (30 × 1.5), and the alert names "first sync, desktop, 50 s, budget 30 s (45 s on this runner)"

#### Scenario: Memory stays absolute
- **WHEN** the reference workload takes twice its baseline and the server's idle memory is 70 MB against a 60 MB budget
- **THEN** the benchmark fails: memory is not scaled

#### Scenario: No telemetry
- **WHEN** the benchmark runs the app with network logging
- **THEN** no request carries the measurement marks and the only requests go to the local server
