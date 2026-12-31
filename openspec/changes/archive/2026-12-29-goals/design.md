# Design

## Context

See `proposal.md` for motivation and scope. OpenTodo already has:
- Personal op-log entities (`objective`, `memory`, `review`) in `internal/sync/ops.go` that resolve to the author's personal scope, sync to the author's devices only, and encrypt `Content: true` fields under E2EE.
- Pure device-side habit statistics (`web/src/lib/habits.ts`, `habitDay.ts`, `habitTargets.ts`) that compute kept periods and streaks offline.
- A sidebar space switch (`Tasks | Notes | Habits`) in `web/src/app/layout/Sidebar.tsx` and feature switches in `HowYouWorkSection.tsx`.

## Goals / Non-Goals

**Goals:**
- Derive goal progress purely on the device from local Dexie rows (`tasks`, `projects`, `labels`, `goals`, `goal_links`, `goal_metric_entries`), so Goals work 100% offline and converge automatically.
- Keep Goals completely independent of Habits: works when Habits is off, and surfaces habit-linked trackers in Habits when both are on.
- Deliver in three clean internal phases (derived progress + trackers → manual metrics + sub-goals → period switcher) without changing op schemas between phases.

**Non-Goals:**
- No server-side progress computation in this change (can be added later alongside MCP/CLI/assistant tools).
- No new runtime dependencies (charts use lightweight inline SVG like `HabitsOverview` / `HabitPage`).
- No shared/workspace-scoped goals.

## Decisions

### D1. Data model: three additive personal entities + one `user_prefs` field
All new fields/entities are strictly additive in `internal/sync/ops.go` (regenerated into `web/src/generated/opSchema.ts` via `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`):
- `user_prefs.goals`: `kString`, default `""` (`"on"` = on; empty or unknown = off, unknown preserved).
- `goal` (personal scope): `title` (`Content: true`), `start_date`, `target_date`, `parent_id` (nullable), `counts_towards_parent` (bool), `pinned_to_today` (bool), `color` (string), `icon` (nullable string from icon catalogue), `metric_kind` (`"" | "total" | "latest" | "running_average"`), `metric_start` (nullable number), `metric_target` (nullable number), `metric_unit` (`Content: true`), `metric_direction` (`"" | "above" | "below"`), `metric_window_weeks` (number, 0 = all), `done_at` (number, 0 = open), `position` (number), `created_at` (number), `deleted_at` (nullable number).
- `goal_link` (personal scope): `goal_id`, `target_kind` (`"habit" | "project" | "label"`), `target_id`, `weight` (number, default 1), `created_at`, `deleted_at`. Deterministic id `NameID("goal-link", goal_id:target_kind:target_id)` so concurrent links to the same target converge to one row.
- `goal_metric_entry` (personal scope): `goal_id`, `date` (`YYYY-MM-DD`), `value` (number), `note` (`Content: true`), `created_at`, `deleted_at`.

*Alternative considered:* embedding links as a JSON array on `goal`. Rejected because concurrent edits on two devices would overwrite each other; separate `goal_link` rows with deterministic IDs converge cleanly per link.

### D2. Pure scoring engine (`web/src/lib/goals.ts`)
- **Habit item**: reuses the habit's own period-kept logic (`habitDay.ts` / `habitTargets.ts`) over completed periods within `[windowStart, min(windowEnd, logicalToday)]`. Current unfinished period is excluded; extra check-ins do not carry over.
- **Project / label item**: counts tasks belonging to the project (or carrying the label) that are in play during the window: `completed / (completed + open)`.
- **Metric item**:
  - `total`: `clamp((sum - start) / (target - start), 0, 1)` (handles both increasing and decreasing targets).
  - `latest`: `clamp((latest - start) / (target - start), 0, 1)`.
  - `running_average`: share of completed periods whose average meets the `above`/`below` threshold.
- **Sub-goal item**: recursive evaluation of child goals with `counts_towards_parent: true` (cycle-guarded by visited set).
- **Weighted average & pace**: `progress = sum(score_i * weight_i) / sum(weight_i)` capped at `1.0`. `expectedPace = clamp((today - windowStart) / (windowEnd - windowStart), 0, 1)`. On pace when `progress >= expectedPace` (or `done_at > 0`).
- **Period switcher**: `week`, `month`, `quarter`, `year`, `whole` simply narrows `[windowStart, windowEnd]` and re-runs the same pure evaluator.

### D3. Interface budget & navigation (`docs/interface-guide.md`)
- **Primary sidebar destinations**: unchanged (stays <= 6). Goals is a **sidebar space** in the space switch (only shown when `user_prefs.goals === 'on'`), matching `Notes` and `Habits`.
- **Chrome rows**: Goals home and Goal page each use one `PageHeader` row (<= 2 rows of chrome).
- **Scroll regions**: one main scroll region + sidebar (<= 3).
- **Trackers on Today & Habits**:
  - Today shows pinned goals only when `pinned_to_today` is true (zero footprint by default), rendered as a compact horizontal row matching `TodayStrip`'s visual language.
  - Habits overview shows habit-linked goal trackers only when both Habits and Goals are on and at least one open goal links to a habit.
- **Keyboard shortcut**: register `g` then `Shift+G` (or next free `g` chord verified against the shortcut registry) with zero conflicts.

### D4. Dependencies & footprint
- Zero new Go or npm dependencies. Container image size and runtime memory impact: negligible (3 small SQLite tables, lazy-loaded `web/src/app/goals/` chunk).

## Risks / Trade-offs

- **Sub-goal date clamping under concurrent offline edits** → Clamping runs locally in the same batch when editing a parent; if two devices concurrently narrow parent and widen child offline, the UI highlights out-of-range child dates and clamps on next edit without data loss.
- **Large task histories slowing project/label scoring** → Memoize per-goal scoring in a dedicated hook keyed on local Dexie table revisions; only evaluate active goals for trackers.
- **Bundle budget headroom** (currently ~3.6 KB on entry static imports) → Lazy-load `web/src/app/goals/` behind the router and `GoalsSidebar` (just like `HabitsSidebar`), keeping entry chunk impact near zero.
