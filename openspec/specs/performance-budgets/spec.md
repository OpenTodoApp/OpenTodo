# performance-budgets Specification

## Purpose
The performance budgets of a 10,000-task account and how the benchmark measures them (the budgets themselves arrive with performance-10k).

## Requirements

### Requirement: Completion measured as an interaction
The nightly benchmark SHALL time completing a task in the 2,000-row list, on desktop and in the phone profile, as the browser measures an interaction for Interaction to Next Paint: the Event Timing entries (`PerformanceObserver` of type `event`, duration threshold 16 ms) of the input's interaction, grouped by interaction id, taking the longest entry's duration, which runs from the input to the next paint after its handlers (processing plus presentation). An interaction with no entry SHALL count as 16 ms. The budget SHALL apply to the 95th percentile of the ten completions of a run and the median of five runs, as for the other metrics. The benchmark SHALL check that the row's change was in the document by the interaction's paint and, when it was not, SHALL count the time to the frame after the change for that completion and say so in its log. It SHALL stop with an error in a browser without Event Timing. For at least one release it SHALL also report, without a budget, the earlier timer of the same completions (from the input to the frame after the change, then a task).

#### Scenario: A completion whose tick paints with the click
- **WHEN** the benchmark clicks a task's checkbox and the tick is in the document before the click's next paint
- **THEN** the sample is the click interaction's longest Event Timing duration

#### Scenario: A tick drawn a frame late
- **WHEN** the row changes only after the interaction's paint
- **THEN** that sample is the time from the input to the frame after the change, and the log names the completion as late

#### Scenario: Comparing with the earlier timer
- **WHEN** the nightly report is read
- **THEN** it holds the completion's budgeted interaction p95 and, marked as reported only, the earlier timer's p95 of the same completions

### Requirement: Deterministic 10,000-task fixture
The repository SHALL provide a command, never linked into the server, that builds from a fixed seed a data directory holding one account with 10,000 tasks (6,000 open, 3,500 completed, 500 in the Trash), 60 projects of which one holds 2,000 open tasks and 3 are shared with a second member, 150 sections, 40 labels, 1,500 subtasks, 2,000 tasks with notes, 3,000 due dates, 400 recurring tasks, 600 reminders, 2,000 comments, 1,000 time entries and 8 saved views, plus a variant of the same account with end-to-end encryption on. Every row SHALL be written through the operation log. Two runs with the same seed SHALL produce the same entity ids, field values and counts, and the command SHALL write a summary of the counts and the ids the benchmarks use.

#### Scenario: Same seed, same data
- **WHEN** the fixture command runs twice with the default seed into two empty directories
- **THEN** both summaries are identical and a sync pull from cursor 0 returns the same entity ids and values in both

#### Scenario: Data arrives through ops
- **WHEN** a device signs in to the fixture account
- **THEN** it receives all 10,000 tasks by ordinary sync pulls, because every row has its ops in the log

### Requirement: Notes fixture and storage budgets
The repository SHALL provide, through the same fixture command, a nightly-only notes fixture on top of the 10,000-task account: 500 notes growing to about 10 KB of text each, half standalone notes (task notes until standalone notes exist) and half task notes, each saved about 300 times over twelve months, with 50 of them edited within the last 30 days, written through the operation log with real mergeable documents and receipt times spread over the year. After the server's compaction has run to completion, the nightly benchmark SHALL measure and gate: the database file at most 250 MB, of which the notes' share at most 100 MB; a full compaction of the fixture within 120 s with no write waiting more than 100 ms behind it; the first sync of a new device within 45 s on desktop, 110 s in the phone profile and 120 s on the reference phones; IndexedDB usage after that sync at most 120 MB on desktop; opening the Notes page within 400 ms and 1,200 ms and a note search keystroke at the 95th percentile within 50 ms and 150 ms once the Notes page exists; and the JavaScript heap after the notes session at most 170 MB. It SHALL also report, ungated, the database size before compaction, the operations and bytes compaction removed and the bytes the first sync pulled. Every device of the benchmark SHALL end with identical notes, so compaction is shown not to break convergence. A failing phone first-sync or IndexedDB budget SHALL lead to a separate change for loading note bodies on demand rather than to a raised budget.

#### Scenario: Compaction shrinks the notes fixture
- **WHEN** the nightly run generates the notes fixture (about 2 GB of log) and the compaction job completes
- **THEN** the database file is at most 250 MB, and the report shows the size before and the operations and bytes removed

#### Scenario: Phone first sync with notes
- **WHEN** a new device in the phone profile signs in to the compacted notes account
- **THEN** all tasks and notes are local within 110 s, and the device shows the same notes as the desktop device

#### Scenario: Compaction regresses
- **WHEN** a change makes compaction keep every superseded note version
- **THEN** the nightly benchmark fails naming "database file after compaction" with its size and the 250 MB budget

#### Scenario: Phone budget missed
- **WHEN** the reference phone's first sync of the notes account takes 160 s
- **THEN** the record links an issue proposing note bodies on demand, and the budget is not raised

### Requirement: Published performance budgets
The repository SHALL publish `docs/performance.md` with the budgets kept as data in `scripts/perf/budgets.json`, and the repository checks SHALL fail when the two differ. With the 10,000-task fixture, the budgets SHALL be at most: cold start with local data to the Today list ready 1,200 ms on desktop and 3,000 ms in the phone profile (4× CPU throttling, 412×915 viewport); opening the 2,000-task project 400 ms and 1,200 ms; search keystroke to updated results at the 95th percentile 50 ms and 150 ms; evaluating an 8-clause saved view 100 ms and 300 ms; completing a task in the 2,000-row list to the next paint at the 95th percentile 50 ms and 150 ms; a cursor move to the next paint at the 95th percentile 16 ms and 50 ms; first sync of a new device 30 s and 75 s, with no main-thread task longer than 200 ms on desktop; a remote edit painted on another device within 1,000 ms over the live channel; JavaScript heap after the scripted session 150 MB; IndexedDB usage 80 MB. Server budgets SHALL be at most: start to healthy 2 s; idle resident memory 60 MB; peak resident memory 150 MB during one device's full first pull and 200 MB during the JSON export; a 1,000-operation pull page 80 ms and a 100-operation push 100 ms at the 95th percentile; listing the 2,000-task project over REST 150 ms and reading one task 10 ms at the 95th percentile; the full JSON export 3 s; the MCP `search_tasks` tool 200 ms at the 95th percentile; database file 150 MB. A budget SHALL only be raised in a change that states the reason.

#### Scenario: Reading the budgets
- **WHEN** a self-hoster opens `docs/performance.md`
- **THEN** it lists every metric with its limit per setting, the fixture's composition, and the latest reference-device results, or says plainly that no real device has been measured yet

#### Scenario: Budget file and page disagree
- **WHEN** a change raises the search budget in `budgets.json` without updating the docs page
- **THEN** the repository check fails naming the metric

### Requirement: Count checks at 10,000 tasks on every pull request
CI SHALL run, on every pull request that changes code, deterministic scale tests at 10,000 tasks that assert counts rather than times: opening Today reads the tasks table at most once; a search keystroke performs no IndexedDB read; completing a task in a 2,000-row list re-renders at most 3 rows; each pulled page is applied in one local transaction; a pull page runs a number of database queries independent of the account size; a push of 100 operations runs a bounded number of statements per operation; and the export's allocations per task stay below a fixed bound. Offline behaviour and convergence SHALL be unchanged by any optimisation these tests guard: the scale tests SHALL also assert that two devices applying the fixture's ops in different orders end with identical rows.

#### Scenario: A search reads the database per keystroke
- **WHEN** a change makes the palette query IndexedDB on every keystroke
- **THEN** the web scale tests fail naming the search test and the read count

#### Scenario: A pull page query grows with the account
- **WHEN** a change makes the pull page query once per project
- **THEN** the Go scale test fails with the query count at 60 projects against the bound

#### Scenario: Convergence at scale
- **WHEN** the scale test applies the fixture's ops to two local stores in two different orders
- **THEN** the two stores hold identical rows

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

### Requirement: Reference device results when real devices are available
The budgets marked for reference devices SHALL be measured on a 2022 mid-range Android phone in the Android shell, an iPhone 12 in the iOS shell, and the server metrics on a Raspberry Pi 4 with 4 GB, and recorded in `docs/performance/results-<version>.md` with the device, OS version, app version and each value, once the project has those devices or a device lab (owner decision 2026-11-07: none was measured for 1.0, issue #990). Device budgets SHALL be at most: cold start 3,000 ms; opening the 2,000-task project 1,200 ms; search keystroke 150 ms and completing a task 150 ms at the 95th percentile; first sync 90 s; app process memory 350 MB; Raspberry Pi server values at most four times the CI server budgets. Until real devices are measured, no release SHALL require the record, and `docs/performance.md` SHALL state that the release's budgets were measured in CI only (desktop, the phone profile and the server) and that no real device was measured. When a minor release from 1.0.0 on has a record, `make release-prepare` SHALL refuse it while a value is not a number or is over budget without a link to an issue.

#### Scenario: Releasing without device results
- **WHEN** a maintainer runs `make release-prepare VERSION=1.1.0` and `docs/performance/results-1.1.0.md` does not exist
- **THEN** the gate passes without a warning, and `docs/performance.md` says no real device was measured

#### Scenario: A record over budget without an issue
- **WHEN** `docs/performance/results-1.1.0.md` shows first sync on the Android phone at 97 s with no issue link
- **THEN** `make release-prepare VERSION=1.1.0` fails naming the record, the metric and the 90 s budget

#### Scenario: Over budget with an issue
- **WHEN** the record shows first sync on the iPhone at 97 s with a link to an open issue
- **THEN** the release may proceed and `docs/performance.md` shows the value as over budget with the issue
