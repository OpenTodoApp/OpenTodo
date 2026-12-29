---
title: Performance budgets
summary: "How fast OpenTodo is with 10,000 tasks: the budgets for the app, phones and the server, the test account, how they are checked and the latest results."
audience: developer
section: Internals
specs: [performance-budgets]
screens: []
order: 40
---
# Performance budgets

OpenTodo is meant to stay fast for people who arrive with years of history:
thousands of open tasks and tens of thousands done. These pages give the
numbers it is held to with a 10,000-task account, on a computer, in a phone
profile and on a small server, and how they are checked.

**1.0 was measured in CI only.** Every budget 1.0 promises is timed every night
on a GitHub Actions runner: in desktop Chromium, in a phone profile that
emulates a phone in that same Chromium, and on the server binary. No real phone,
iPhone or Raspberry Pi was measured for 1.0, because the project has none of
the reference devices. The phone profile slows the runner's CPU four times and
uses a phone's screen and touch input; it talks to a server on the same machine,
so it does not emulate a mobile network, a phone's memory limits or its
WebView. The Android, iPhone and Raspberry Pi 4 columns below are the targets
for real devices, measured after 1.0
([#990](https://github.com/OpenTodoApp/OpenTodo/issues/990)).

- [The test account](#the-test-account)
- [Budgets](#budgets)
- [How the budgets are checked](#how-the-budgets-are-checked)
- [Run the benchmark yourself](#run-the-benchmark-yourself)
- [Latest results](#latest-results)

## The test account

`perfseed` (`go run ./cmd/perfseed -data <empty directory>`) builds the same
account from a fixed seed every time, through the operation log, so a device
signs in to it by ordinary sync:

| What | How many |
| --- | --- |
| Tasks | 10,000: 6,000 open, 3,500 completed, 500 in the Trash |
| Projects | 60, one holding 2,000 open tasks, 3 shared with a second member |
| Sections, labels | 150, 40 |
| Subtasks | 1,500 |
| Tasks with notes | 2,000 (median 400 characters) |
| Due dates, recurring tasks, reminders | 3,000, 400, 600 |
| Comments, time entries, saved views | 2,000, 1,000, 8 |

`-encrypted` builds the same account with end-to-end encryption on, and
`-scale 5` a 50,000-task account (measured at night, not held to a budget).
The command is a development tool: it is not part of the server.

## Budgets

The limits live in [`scripts/perf/budgets.json`](../scripts/perf/budgets.json);
these tables show the same values, and a repository check fails when the two
differ. A limit is raised only in a change that says why.

An interaction is timed from the input to the frame after its change, so even one
that does nothing measures about a frame. The interaction limits follow common
response-time guidance: on a computer the cursor within three frames (50 ms) and a
completion or keystroke within 100 ms; in the phone profile 150 ms for the cursor and
200 ms for a completion or keystroke.

Completing a task is timed the way browsers measure responsiveness for
[Interaction to Next Paint](https://web.dev/articles/inp) (INP), the Core Web Vital
for how quickly a page answers a tap, click or key: the browser itself reports,
through its Event Timing API, how long each event of the click took from the input
to the next paint on screen after the app handled it. The benchmark takes the
longest event of the click, as INP does, and checks that this paint already shows
the tick. A click the browser handled in under 16 ms (the smallest time it reports)
counts as 16 ms. Until November 2026 the benchmark used its own timer instead,
which stopped at the first piece of work the page ran after the next frame: a point
of the benchmark's choosing, which could wait behind other work after the tick was
shown, rather than the paint itself. The nightly report still gives that number,
without a limit (`complete-task-frame`), so the two can be compared.

What a slow completion waits for is the work left over from the one before it. Since
November 2026 that work follows the rows a write changed (OpenSpec change
`incremental-list-updates`): the lists, their groups, the row details, the sidebar's
counts and the app badge are worked out from those rows instead of from all 10,000
tasks, and checked against a full recomputation by a test that applies random
writes; the list is drawn once per completion; and a long list lets the browser skip
blocks of about 25 rows far from the screen instead of deciding for every row on
every frame and every tap.

The settings:

- **Desktop**: Chromium on the CI runner.
- **Phone profile**: the same runner with the CPU slowed four times and a
  412 × 915 screen.
- **Android, iPhone**: a 2022 mid-range Android phone in the Android app and an
  iPhone 12 in the iOS app, to be measured by hand. Not measured yet: real
  devices come after 1.0 ([#990](https://github.com/OpenTodoApp/OpenTodo/issues/990)).
- **Server**: the server binary on the CI runner; **Raspberry Pi 4** (4 GB,
  arm64 image), with four times the server's limits, to be measured by hand
  after 1.0 like the phones.

### The app

| Metric | Unit | Desktop | Phone profile | Android | iPhone |
| --- | --- | --- | --- | --- | --- |
| `cold-start` Cold start with the data on the device, to the Today list | ms | 1,200 | 3,000 | 3,000 | 3,000 |
| `open-project` Open the 2,000-task project, to the list | ms | 400 | 1,200 | 1,200 | 1,200 |
| `search-keystroke` A keystroke in search, to the updated results (95th percentile) | ms | 100 | 200 | 150 | 150 |
| `saved-view` A saved view of eight clauses, to the list | ms | 100 | 300 | — | — |
| `complete-task` Completing a task in the 2,000-row list, from the click to the paint that shows the tick, as INP measures it (95th percentile) | ms | 100 | 200 | 150 | 150 |
| `cursor-move` Moving the cursor with j or k, to the paint that shows it, as INP measures it (95th percentile) | ms | 75 | 200 | — | — |
| `cursor-settle` The same move, to the frame after it and a task: the side panel has caught up (95th percentile) | ms | 300 | 300 | — | — |
| `first-sync` First sync of a new device, sign-in to all 10,000 tasks on it, starting on the Inbox | s | 30 | 75 | 90 | 90 |
| `first-sync-long-task` Longest main-thread task during that sync | ms | 200 | — | — | — |
| `remote-edit` An edit on another device, painted here | ms | 1,000 | — | — | — |
| `js-heap` JavaScript heap after the session | MB | 150 | 150 | — | — |
| `indexeddb` Storage the app uses on the device | MB | 80 | — | — | — |
| `app-memory` Memory of the app's process | MB | — | — | 350 | 350 |

**The desktop and phone time limits are relative to the runner**, as the server's are below. Each run first times a fixed browser reference workload on a blank page of the same browser and CPU throttling: 2,000 rows built, sorted, searched and through JSON, then drawn as a list and laid out (`scripts/perf/reference.mjs`). A limit in ms or s is multiplied by the reference's median over the setting's baseline (`browserReference` in `budgets.json`), and the absolute limit × 1.5 holds on any runner. Memory and storage stay absolute. A setting without a baseline keeps absolute limits. The same code read 216 to 296 ms for a phone completion on different nights ([#2326](https://github.com/OpenTodoApp/OpenTodo/issues/2326)).

### The server

| Metric | Unit | Server | Raspberry Pi 4 |
| --- | --- | --- | --- |
| `server-start` Start to healthy | ms | 2,000 | 8,000 |
| `server-idle-rss` Memory when idle | MB | 65 | 240 |
| `server-pull-rss` Peak memory during one device's first sync | MB | 150 | 600 |
| `server-export-rss` Peak memory during the JSON export | MB | 110 | 440 |
| `server-pull-page` A sync page of 1,000 operations (95th percentile) | ms | 80 | 320 |
| `server-push` A push of 100 operations (95th percentile) | ms | 100 | 400 |
| `server-list-project` `GET /api/v1/tasks?project_id=` of the 2,000-task project (95th percentile) | ms | 170 | 600 |
| `server-get-task` `GET /api/v1/tasks/{id}` (95th percentile) | ms | 10 | 40 |
| `server-export` The full JSON export | ms | 3,000 | 12,000 |
| `server-mcp-search` The MCP `search_tasks` tool (95th percentile) | ms | 200 | 800 |
| `server-db-size` The database file | MB | 150 | 150 |

**The server's time limits are relative to the runner.** Each run also times a fixed reference workload, SQLite reads and JSON of 2,000 rows, with the same driver as the server (`internal/perf/reference_test.go`). A server limit in ms or s is multiplied by that run's reference time over its baseline (`reference` in `budgets.json`), so a runner twice as slow is allowed twice the time. The absolute limit × 1.5 holds on any runner. Memory and sizes stay absolute. `server-list-project` is 170 ms: its floor is SQLite's cost per row, and the same code read 95 to 161 ms on different runners ([#1656](https://github.com/OpenTodoApp/OpenTodo/issues/1656)).

`server-idle-rss` is 65 MB: at start the server checks every file of the embedded web app against its signed list, which reads the whole app, about 9 MB, so the figure grows with the app. Five runs of one night spread over 1 MB, and the last nights read 57 to 61 MB, too close to the old 60 MB ([#3975](https://github.com/OpenTodoApp/OpenTodo/issues/3975)). The memory the check allocates while decoding is handed back to the system when it ends.

### With a year of note history

The notes fixture adds 500 notes of about 10 KB each to the account, half
standalone notes and half task notes, each saved about 300 times over twelve
months (about 2.6 GB of history before the server's
[compaction](backups.md) runs). It is built and measured every night with the
other budgets, in its own job.

What the notes keep after compaction is set by its rules: one revision per day
of each note's text, every save of the last 30 days, and the current note,
which the database holds twice (the operation and the stored value). That is
116 MB on this fixture, hence the 130 MB limit.

| Metric | Unit | Server | Desktop | Phone profile | Android | iPhone | Raspberry Pi 4 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `notes-db-size` The database file after compaction | MB | 250 | — | — | — | — | 250 |
| `notes-share` What the notes take of it | MB | 130 | — | — | — | — | — |
| `notes-compaction` A full compaction of the fixture | s | 120 | — | — | — | — | 480 |
| `notes-push-wait` The longest a write waits behind compaction, leaving out the single slowest (a runner's disk alone can stall one write; the longest is reported) | ms | 100 | — | — | — | — | — |
| `notes-first-sync` First sync of a new device, tasks and notes | s | — | 45 | 110 | 120 | 120 | — |
| `notes-indexeddb` Storage on the device after that sync | MB | — | 120 | — | — | — | — |
| `notes-page` Open the Notes page | ms | — | 400 | 1,200 | 1,200 | 1,200 | — |
| `notes-search` A keystroke in the note search (95th percentile) | ms | — | 50 | 150 | 150 | 150 | — |
| `note-references` Open a note other notes link to, before anything built the link index, to its Linked references painted | ms | — | 200 | 600 | — | — | — |
| `notes-graph` Open the Notes graph (`/notes?view=graph`) to its first paint, the first visit on the device (the layout runs, nothing stored) | ms | — | 800 | 2,000 | — | — | — |
| `notes-graph-frame` A mouse-wheel zoom of the graph to the frame that shows it (95th percentile) | ms | — | 50 | 150 | — | — | — |
| `notes-js-heap` JavaScript heap after the notes session | MB | — | 170 | 170 | — | — | — |

The report also gives, without a limit, the database size before compaction,
the operations and bytes compaction removed, and the bytes a new device pulls,
both as the app does it (its first copy leaves out superseded note history, see
[Sync](sync.md#exchange)) and as an older client does (the whole log).
If a phone misses its first-sync or storage budget after compaction, the answer
is loading note bodies on demand, not a higher budget. The first complete run
(2026-11-03, [#590](https://github.com/OpenTodoApp/OpenTodo/issues/590)) did not
need it: a new device's first sync took 21 s on the computer and 46 s in the
phone profile and left 17 MB on the device, after compaction (2.65 GB to 238 MB
in 50 s, no write waiting more than 35 ms) and with the first copy downloading
43 MB instead of 2 GB.

The Notes graph is timed in the same session, after Linked references: `/notes?view=graph` is opened with nothing stored on the device (the layout runs in 8 ms slices), timed to the graph's first frame, then the mouse wheel zooms twelve times over its middle, each timed from the input to the frame that shows it.

The note search is timed in the same session: the Notes page opens a second
after the first sync ends, the search field is tapped and "kitchen" typed, one
key at a time, each timed from the key to the updated results. Until November
2026 one of those keys took 110 to 270 ms in the phone profile (the other keys
20 to 50 ms), from work the first sync left for just after it: the activity log
of the whole sync written in one go (half a second of the page's time), and the
screen catching up with every list only after that; a key typed then waited
for it, and for the search index the page had had no spare moment to build, so
that key prepared most of 2,500 notes itself. Now every list catches up as soon
as the last page is pulled, the activity log is written in slices of 500 entries
the page can answer a key between, the index is built in slices of 8 ms right
after the page opens instead of only in idle moments, preparing a note is about
twice as fast (no pattern walks a 10 KB note to find nothing to do), and a row
lays out a preview of at most 300 characters, not the whole note, and none while
it shows a search snippet. On the same machine the phone profile's slowest key
went from 233 ms (median of five runs) to 63 ms.
The search's suggestions (`kind:` while "ki" is typed) later cost the key that
opened them a layout of the whole page, from the list setting its scroll position
to the top it was already at: the phone profile's second key went from about
55 ms to 135 ms, and the nightly failed at 152 ms
([#1419](https://github.com/OpenTodoApp/OpenTodo/issues/1419)); a list drawn at
its top no longer sets it.

`NOTES=1 make perf` runs it (`NOTES_SEED_FLAGS="--notes 50"` for a quick look).

## How the budgets are checked

**On every pull request**, tests count work at 10,000 tasks instead of
timing it, so a slow runner cannot make them fail:

- opening Today reads the tasks table at most once, a search keystroke reads
  nothing from the device's database, and completing a task in a 2,000-row list
  draws at most three rows again (`web/src/app/scale10k.perf.test.tsx`, CI's web
  scale tests), also in a summarised Upcoming of 2,000 dated tasks, which draws
  only its first three days' rows (`web/src/app/calmUpcoming.perf.test.tsx`);
- the native Today's view (OpenSpec change `native-today-android`), what the app
  hands the Android app's own Today on each change, takes under 8 ms of CPU for
  200 rows on the 10,000-task account (about 3 ms measured;
  `web/src/app/surfaces/todayView.perf.test.ts`): measured as CPU time, which a
  busy runner does not stretch; a native list's view (`native-lists-android`:
  Inbox, Upcoming, a project, a label) keeps the same budget for 200 rows of a
  project in three sections (`web/src/app/surfaces/listView.perf.test.ts`);
- the native quick add's preview (`native-quick-add`), what the app hands the
  Android sheet on each keystroke, takes under 2 ms of CPU for a 120-character
  line with 40 projects and 20 labels (about 0.6 ms measured, the date words and
  project tokens kept between keystrokes;
  `web/src/app/surfaces/quickAddView.perf.test.ts`);
- the native tablet sidebar's view (`native-tablet-android`), what the app hands
  the Android tablet frame on each change the sidebar sees, takes under 4 ms of
  CPU for 220 projects in twenty folders, 60 labels and 30 views
  (`web/src/app/surfaces/sidebarView.perf.test.ts`);
- each page of a first sync is written in one local transaction, and two
  devices that receive the same operations in different orders end with the
  same rows;
- a sync page runs as many database statements with 60 projects as with one,
  a push runs a bounded number per operation (`internal/perfseed`), and the
  export allocates a bounded amount per task (`internal/httpapi`);
- the MCP `search_tasks` tool reads the full records of the tasks that match
  and of what they show (their blockers and their series' records), not every
  task (`internal/agenttools`).

**Every night** the benchmark times every desktop, phone-profile and server
metric five times and fails when a median is over its limit (a time
limit scaled to the runner, as above); the nightly alert
names the metric, the median, the limit and, for a time, the limit on that
runner ("first sync, desktop, 41 s, budget 30 s (33 s on this runner)").

**On real devices, after 1.0.** The device budgets are to be measured on the
reference phones and a Raspberry Pi 4 ([scripts/perf/device.md](../scripts/perf/device.md))
and recorded in `docs/performance/results-<version>.md`. No release requires
that record yet ([#990](https://github.com/OpenTodoApp/OpenTodo/issues/990));
when a release has one, `make release-prepare` checks its values against the
budgets.

The app marks a few moments in the browser's own performance timeline
(`ot:list-ready`, `ot:search-results`, `ot:sync-idle`, `ot:remote-applied`). The
benchmark reads them there; they are never sent anywhere. `ot:search-results` is
marked once per typed text, when the search's results show; the notes and filter
results the search adds after a short pause are outside the `search-keystroke` number.

## Run the benchmark yourself

```sh
make perf            # builds the app, the server and the account, then runs every budget five times
PERF_RUNS=1 make perf   # one run, for a quick look
PERF_ONLY=complete-task PERF_PROFILES=phone make perf   # the browser session stops once it has that metric, and only it is judged
```

It needs Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`)
and Linux for the server's memory figures. The report is written to
`perf-report/` (`server.json`, `web.json`).

## Latest results

Reference-device results are to be recorded per release in `docs/performance/`.
No release has a record yet, 1.0 included: its budgets were measured in CI only,
and the first real-device record comes after 1.0
([#990](https://github.com/OpenTodoApp/OpenTodo/issues/990)).
