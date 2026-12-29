# Proposal

## Why

People use OpenTodo for tasks, habits, projects, labels and time tracking, yet the longer-running target those serve ("run a half marathon by June", "keep sleep above 7 hours") has no place in the app. Unlike a detached OKR list that people abandon because it duplicates their work, a goal in OpenTodo derives its progress automatically from habits, projects and labels already tracked in the app, with an optional hand-logged metric only for quantities no task can measure (weight, savings).

## What Changes

- **Goals capability (`goals`)**:
  - Personal `goal` entity (title, start date, target date, optional parent goal, `counts_towards_parent`, `pinned_to_today`, optional colour/icon, optional metric configuration, `done_at`, `position`, `created_at`, `deleted_at`) synced through the op log in the user's personal scope.
  - `goal_link` entity (linking a goal to any habit series, project or label, with a weight defaulting to 1) and `goal_metric_entry` entity (dated numeric entries for goals with a manual metric).
  - Pure, offline-first progress calculation shared across devices:
    - **Habit**: share of periods kept between start and target dates using the habit's own "kept" rule (no carry-over, current period excluded until it ends).
    - **Project or label**: `completed / (completed + open)` for tasks in play.
    - **Metric**: `total`, `latest`, or `running_average` (scored by periods kept above/below a threshold).
    - **Sub-goal**: child goal's own progress when `counts_towards_parent` is on; child dates clamped within parent dates.
    - Weighted average capped at 100%, **on pace** status (progress vs. share of elapsed time), progress-over-time chart against the on-pace line, per-item breakdown, metric history, and a **period switcher** (week, month, quarter, year, whole goal).
  - Per-user **Goals** switch (`user_prefs.goals`, off by default) in **Settings → Account → How you work**; off means off (no space, no trackers, nothing deleted).
  - Authenticated REST routes (`/api/v1/goals`, `/api/v1/goals/{id}`, metric entries) through `routes.handle(..., signedIn, ...)`, JSON export inclusion, and end-to-end encryption for user-written content.
- **Goals sidebar space & home-page trackers**:
  - A dedicated **Goals** space in the sidebar space switch (independent of Habits; shown when Goals is on), listing active goals and opening the Goals home and per-goal dashboard.
  - **Optional trackers on Today**: goals with `pinned_to_today` on appear as compact progress trackers on Today (opt-in, zero clutter by default).
  - **Optional trackers in the Habits overview**: when both Goals and Habits are on and at least one active goal links to a habit, the Habits screen shows compact trackers for those habit-linked goals.
- **Out of scope**:
  - Linking Goals to Objectives (`plan-objectives` stays independent; linking can come later).
  - Shared/workspace-scoped goals (goals start personal, like Objectives).
  - AI assistant tools, MCP tools, CLI commands and routine steps for goals (follow-up change once the core model settles).
  - No new mandatory environment variables and no breaking change to the op log format.
- **Roadmap**: Advances the Habits area in `ROADMAP.md` and [issue #2605](https://github.com/OpenTodoApp/OpenTodo/issues/2605).

## Capabilities

### New Capabilities
- `goals`: Dated personal goals with progress derived from linked habits, projects, labels, sub-goals and optional manual metrics, with on-pace status, progress chart, period switcher, Goals space, and optional Today and Habits-overview trackers.

### Modified Capabilities
- `app-shell`: Add **Goals** as an optional sidebar space in the space switch when `user_prefs.goals` is on (independent of Habits).
- `habits`: Show compact trackers for habit-linked goals on the Habits screen when both Habits and Goals are on.

## Impact

- **Sync & storage**: Additive op-log entities (`goal`, `goal_link`, `goal_metric_entry`) and additive `user_prefs.goals` in `internal/sync/ops.go`; regenerated `web/src/generated/opSchema.ts`; SQLite tables/projections; Dexie tables in `web/src/lib/db.ts`.
- **Server**: New `internal/httpapi/goals.go` routes behind `signedIn` policy; export/backup inclusion.
- **Web**: New `web/src/lib/goals.ts` (pure scoring & pace math) and `web/src/app/goals/` (space sidebar, Goals home, Goal detail page, Goal form, Today/Habits tracker strip); `HowYouWorkSection.tsx`, `Sidebar`, `Today` and `HabitsScreen.tsx` integration.
- **Dependencies**: None. No new runtime or build dependencies.
- **Docs**: New `docs/goals.md` plus updates to `docs/habits.md` and `docs/contributing/packages.md`.
