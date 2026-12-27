# Proposal: Avoidance habits

## Why

OpenTodo's habits model positive ("build") routines where a day counts only when checked in. Users trying to break a habit (avoiding soda, doomscrolling, late-night snacking, smoking) cannot model it without manually checking off "I didn't do X" every single day — and forgetting to check in falsely breaks their streak.

An avoidance habit inverts the default: every scheduled day without a logged slip is a clean day, and the user only logs a day when they slip (resetting the streak) or skip.

## What changes

- **Additive op-log fields (`internal/sync/ops.go`):**
  - `habit_mode` (`string`, default `""`): `""` (build, default) or `"avoid"`.
  - `slipped` (`bool`, default `false`): marks an occurrence record as a slip.
- **Shared habit engine (`web/src/lib/habits.ts` and `internal/habits/habits.go`):**
  - Add `"slipped"` to `DayState` and `RecordMark`.
  - For `habit_mode == "avoid"`, unlogged scheduled days from `firstDay` up to `today` read as clean (`done`), `slipped` records break the streak and lower strength, `skipped` records stay neutral, and the habit is never `pending` or `overdue`.
  - Streaks count completed clean scheduled days (`firstDay <= d < today`), resetting to `0` immediately if today is logged as `slipped`.
  - Pin avoidance scenarios in `web/src/lib/habits.vectors.json`.
- **Logging, REST API, CLI & MCP:**
  - Support `state: "slipped"` on avoidance habits (and `clear` to undo a slip) in `web/src/lib/habitLog.ts`, `internal/habits/view.go`, `POST /api/v1/habits/{id}/log`, `log_habit`, `create_tasks`/`update_tasks`, and `ot habits`.
  - Expose `mode: "avoid"` (omitted for build habits) in `list_habits` and `get_habit`.
- **UI (web and phone/Android shell):**
  - Mode selector (**Build** / **Avoid**) in `HabitForm`; hide incompatible build-only fields (tiny version, daily amount, period targets) when **Avoid** is chosen.
  - Distinct calm slip mark in `DayMark`, `Thread`, `HabitHistory`, and `HabitYear`.
  - `DayMenu`, `HabitPage`, `HabitBoard`, `HabitRow`, `TodayStrip`, and `PhoneHabits` offer **Log slip** / **Skip** / **Clear** (with Undo) instead of Check in / Tiny version.
- **Docs & locales:** Update `docs/habits.md`, `docs/habit-days.md`, and all 14 locale catalogs in `web/src/locales/`.

## Out of scope

- Multi-slip daily counters (e.g. counting how many cigarettes per day — use an amount habit or a slip note for now).
- Native Kotlin/Swift habit surfaces (Android and iOS shells host the web Habits screens).
- Converting historical build check-in records into slips when switching mode.

## Roadmap

Advances the **Habits area** in `ROADMAP.md`.
