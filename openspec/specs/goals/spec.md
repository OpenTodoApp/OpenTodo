# goals Specification

## Purpose
Lets users set dated personal goals whose progress is derived automatically from linked habits, projects, labels, sub-goals and optional manual metrics, with on-pace status, charts, a dedicated Goals space, and optional trackers on Today and the Habits overview.

## Requirements

### Requirement: Goals switch
Each user SHALL have the additive `user_prefs` field `goals` (empty or unknown = off, `on` = on), editable offline, synced to that user's devices only, and converging by last-writer-wins. Settings → Account → How you work SHALL show **Goals** as a switch, off by default. While off, no Goals space, trackers or goal controls SHALL appear, nothing is deleted, and goals remain in the export and API.

#### Scenario: Turning Goals on and off
- **WHEN** a user turns Goals on in Settings → Account → How you work and later turns it off
- **THEN** the Goals space and trackers appear while on and disappear while off, no goal data is deleted, and the switch syncs across the user's devices

#### Scenario: Unknown value preserved
- **WHEN** a device receives an unknown value for `user_prefs.goals`
- **THEN** it treats Goals as off and leaves the stored value unchanged

### Requirement: Goal entity
The system SHALL store personal `goal` entities with `title` (1–140 chars, content), `start_date`, `target_date` (`YYYY-MM-DD`, `start_date <= target_date`), `pinned_to_today`, optional `color`, `icon`, and metric config, `done_at`, `position`, `created_at` and `deleted_at`. Goals SHALL work offline, sync to the author's devices only, converge per field by last-writer-wins, encrypt content under E2EE, and be included in JSON exports.

#### Scenario: Creating a goal offline
- **WHEN** a user creates a goal while offline and reconnects
- **THEN** it syncs to the user's other devices through the op log and converges without conflict

### Requirement: Sub-goals and date clamping
A goal MAY reference a `parent_id` and set `counts_towards_parent`, with a `weight` (default 1) that sets its share of the parent's progress the way a link's weight does. A sub-goal's dates SHALL fall within its parent's dates; narrowing a parent's dates SHALL clamp its sub-goals' dates to fit in one batch. Sub-goal edits SHALL work offline and converge by last-writer-wins.

#### Scenario: Narrowing a parent goal's dates clamps sub-goals
- **WHEN** a parent goal's target date is moved earlier than a sub-goal's target date
- **THEN** the sub-goal's target date is clamped to the parent's target date in the same batch

#### Scenario: A weighted sub-goal
- **WHEN** a goal has a done sub-goal with weight 3 and an open sub-goal with weight 1, both counting towards it
- **THEN** the goal's progress is 75%

### Requirement: Goal links and weights
The system SHALL store personal `goal_link` entities (`goal_id`, `target_kind` in `habit`, `project`, `label`, `target_id`, `weight` defaulting to 1, `created_at`, `deleted_at`) so a goal can link any number of habits, projects and labels. Links SHALL be creatable, re-weighted and removable offline, sync to the author's devices only, and converge by last-writer-wins.

#### Scenario: Linking a habit and a project with custom weights
- **WHEN** a user links a habit with weight 2 and a project with weight 1 to a goal
- **THEN** both links persist offline, sync to other devices, and weight the habit twice as heavily as the project

### Requirement: Manual metric entries
For a goal configured with a manual metric (`total`, `latest`, or `running_average`, with start value, target value, unit, and optional threshold/window), the system SHALL store personal `goal_metric_entry` entities (`goal_id`, `date`, `value`, `note` content, `created_at`, `deleted_at`). Entries SHALL work offline, sync to the author's devices only, converge by last-writer-wins, encrypt `note` under E2EE, and appear in the goal's metric history. An entry MAY be logged for an earlier date, and a logged entry's date, value and note SHALL be editable and the entry removable from the metric history.

#### Scenario: Logging a metric entry offline
- **WHEN** a user logs a weight entry while offline and syncs later
- **THEN** the entry updates the goal's progress immediately offline and converges on all devices after sync

#### Scenario: Correcting a past entry
- **WHEN** a user opens an entry in the metric history and changes its value, or removes it
- **THEN** the goal's progress recomputes from the corrected entries

### Requirement: Derived progress calculation
Each linked item SHALL score 0–100% locally on the device: habits by share of completed periods kept (no carry-over, current period excluded); projects and labels by `completed / (completed + open)`; metrics by movement from start to target (`total` or `latest`) or periods kept vs threshold (`running_average`); and sub-goals by child progress when `counts_towards_parent` is on. Goal progress SHALL be the weighted average capped at 100%, or 0%/100% by `done_at` when unlinked.

#### Scenario: Habit progress does not reward bunching
- **WHEN** a "3 times a week" habit has 3 check-ins in week 1 and 1 check-in in week 2
- **THEN** its score over those two completed weeks is 50%, not 66%

### Requirement: Pace, progress chart and period switcher
A goal SHALL display its progress, dates, on-pace status (progress compared with elapsed time), a progress-over-time chart against the on-pace line, an item breakdown with scores and weights, and a period switcher (`week`, `month`, `quarter`, `year`, `whole goal`) that scopes every linked item locally and offline. Each period is the calendar week (from the week start setting), month, quarter or year containing today, inside the goal's dates, and the chart's x axis spans that whole period. A goal with no target date SHALL show "Ongoing" in place of the target date.

#### Scenario: Period switcher scopes every linked item
- **WHEN** a user switches a goal's view from whole goal to month
- **THEN** progress, on-pace status and the breakdown recompute over that month's window offline

#### Scenario: The chart spans the chosen period
- **WHEN** a user whose week starts on Sunday switches a goal to Week on a Wednesday
- **THEN** the chart's x axis runs from that Sunday to Saturday, with progress drawn up to today

#### Scenario: A goal with no target date
- **WHEN** a goal has a start date and no target date
- **THEN** its dates read "<start date> → Ongoing"

### Requirement: Goals screen and per-goal page
While Goals is on, the Goals space SHALL open a Goals screen listing active goals (with progress, dates and on-pace status) and a folded Completed group, plus a per-goal dashboard showing progress, pace, chart, breakdown, metric history (when configured) and sub-goals. Every action SHALL be reachable by keyboard alone and work offline.

#### Scenario: Keyboard navigation on Goals screen
- **WHEN** a user navigates the Goals screen and opens a goal using only the keyboard
- **THEN** every control (create, edit, log metric, switch period, mark done) is reachable and operable

### Requirement: Optional goal trackers on Today
While Goals is on, any open goal with `pinned_to_today` enabled SHALL appear as a compact progress tracker on Today (title, progress and on-pace indicator) that opens the goal's page. Goals with `pinned_to_today` off SHALL NOT appear on Today.

#### Scenario: Pinning a goal to Today
- **WHEN** a user enables Pin to Today on a goal
- **THEN** a compact tracker for that goal appears on Today and disappears when unpinned or when Goals is turned off

### Requirement: Sub-goals in the sidebar
The Goals space's sidebar SHALL list each open sub-goal under its open parent goal, indented one level per depth like sub-projects, siblings in goal order; a sub-goal whose parent is completed, deleted or missing SHALL be listed at the top level. A goal with open sub-goals SHALL carry a chevron that folds and unfolds them, also with Left and Right on its row. Which goals are folded SHALL be stored on the device only, never written to the op log, and SHALL default to unfolded. While a goal's page is open, its folded ancestors SHALL be shown unfolded without changing what is stored.

#### Scenario: Folding a goal on one device
- **WHEN** a user folds "Fitness", which has the open sub-goal "Run", and reloads
- **THEN** "Run" stays hidden on this device, and another device still lists "Run" under "Fitness"

#### Scenario: Opening a folded sub-goal
- **WHEN** "Fitness" is folded and the user opens "Run" from the Goals screen
- **THEN** the sidebar shows "Run" under "Fitness", and "Fitness" is folded again once another goal is opened

### Requirement: Goals HTTP API
The server SHALL expose authenticated routes under `/api/v1/goals` (`GET /api/v1/goals`, `POST /api/v1/goals`, `PATCH /api/v1/goals/{id}`, `DELETE /api/v1/goals/{id}`, and metric entry endpoints) registered with the `signedIn` policy. All writes SHALL go through the op log (`ApplyStrict` + `NotifyApplied`).

#### Scenario: Unauthenticated request is rejected
- **WHEN** an unauthenticated client requests `GET /api/v1/goals`
- **THEN** the server responds with `401 Unauthorized`

#### Scenario: Invalid date range is rejected
- **WHEN** an authenticated client submits `POST /api/v1/goals` with `target_date` before `start_date`
- **THEN** the server responds with `400 Bad Request` and writes no operation
