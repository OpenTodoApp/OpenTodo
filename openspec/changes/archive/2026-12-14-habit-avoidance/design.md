# Design: Avoidance habits

## Decisions

### D1: `habit_mode` string field + `slipped` bool field (additive, non-content)
- On `task` in `internal/sync/ops.go`:
  - `habit_mode` (`kString`, default `""`): `""` means build (default), `"avoid"` means avoidance.
  - `slipped` (`kBool`, default `false`): set on an occurrence record (`series_id != ""`).
- **Rejected alternative:** `habit_avoid` boolean. A string `habit_mode` is self-documenting in REST/MCP/CLI JSON (`mode: "avoid"`) and leaves room for future modes without adding competing booleans, while `""` default keeps zero overhead on existing rows.
- **Rejected alternative:** Reusing `missed` or `skipped` for slips. `missed` is a derived absence of a record (cannot carry a note or distinguish a slip on an avoidance habit), and `skipped` already means neutral/rest.

### D2: Streak counts completed clean days (`firstDay <= d < today`)
- For an avoidance habit, `series.due.date` anchors `firstDay` and is never advanced when logging a slip or skip.
- Completed clean days are scheduled days in `[firstDay, today)` with no `slipped` or `skipped` record.
- A `slipped` record on `today` resets `current` to `0` immediately and enters the strength EMA as `0`.
- `pending` and `overdue` are always `false`: avoidance habits never nag or appear in overdue counts.
- `avoidDayState` returns `done` for an unlogged scheduled `today` so `TodayStrip`, `DayStrip`, and `HabitBoard` show the habit as calmly clean without counting it as "still to do".

### D3: Shared contract parity
- Both `web/src/lib/habits.ts` and `internal/habits/habits.go` implement identical `avoidStats` and `avoidDayState` helpers.
- New vectors in `web/src/lib/habits.vectors.json` pin: Day 0 (streak 0), clean multi-day run, slip on past day, slip on today, skip preserving streak, and graduated avoidance habit (`until` stops clean accumulation).

### D4: UI & Accessibility
- `HabitForm` adds a **Build** / **Avoid** radio group above frequency; selecting **Avoid** hides daily target/amount, period targets (week/month), and tiny version.
- `DayMark`, `Thread`, `HabitHistory`, and `HabitYear` draw `slipped` with a distinct shape (`x` glyph / crossed ring) and accessible name (`slipped`) so state never relies on colour alone.
- `HabitPage`, `HabitBoard`, `HabitRow`, `DayMenu`, `TodayStrip`, and `PhoneHabits` adapt labels and actions to **Log slip** / **Undo slip** / **Skip** for avoidance habits.

## Data model & size impact
- Two additive fields in `internal/sync/ops.go`; no migration required; backward-compatible with older clients.
- Zero new dependencies; negligible bundle impact (< 1 KB gzipped in `web`).
